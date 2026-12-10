"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FilePlus2, LayoutTemplate, Plus, Trash2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { confirmar } from "@/components/ui/confirm-dialog";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Modal } from "@/components/ui/modal";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { apiErrorMessage } from "@/lib/graduates";
import { useBorrador } from "@/lib/use-draft";
import {
  QUESTION_TYPE_LABELS,
  type QuestionType,
  type SurveyTemplate,
  TEMPLATES_QUERY_KEY,
  type TemplateQuestion,
  createTemplate,
  deleteTemplate,
  fetchTemplates,
} from "@/lib/surveys";
import { cn } from "@/lib/utils";

/** Selector de plantilla: "En blanco" + predefinidas + propias. */
export function TemplatePicker({ value, onChange }: { value: string | null; onChange: (t: SurveyTemplate | null) => void }) {
  const { data, isPending } = useQuery({ queryKey: TEMPLATES_QUERY_KEY, queryFn: fetchTemplates });
  const [vista, setVista] = useState<SurveyTemplate | null>(null);

  const opcion = (activo: boolean) =>
    cn(
      "flex flex-col gap-1.5 rounded-xl border p-3 text-left text-sm transition-colors hover:border-primary/50 hover:bg-primary/5",
      activo && "border-primary bg-primary/[0.06] ring-1 ring-primary",
    );

  return (
    <div className="flex flex-col gap-2">
      <Label>Empezar desde</Label>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        <button type="button" className={opcion(value === null)} onClick={() => onChange(null)}>
          <span className="flex items-center gap-2 font-medium"><FilePlus2 aria-hidden className="size-4 text-primary" />En blanco</span>
          <span className="text-xs text-muted-foreground">Solo la pregunta de satisfacción; agregas las demás.</span>
        </button>
        {isPending && <p className="p-3 text-sm text-muted-foreground">Cargando plantillas...</p>}
        {data?.map((t) => (
          <div key={t.id} className={opcion(value === t.id)}>
            <button type="button" className="flex flex-col gap-1.5 text-left" onClick={() => onChange(t)}>
              <span className="flex items-center gap-2 font-medium">
                <LayoutTemplate aria-hidden className="size-4 text-primary" />
                {t.name}
              </span>
              <span className="line-clamp-2 text-xs text-muted-foreground">{t.description ?? "Plantilla propia"}</span>
            </button>
            <span className="flex items-center gap-2 text-xs">
              <Badge variant={t.builtIn ? "secondary" : "soft"}>{t.builtIn ? "Sistema" : "Propia"}</Badge>
              {t.questions.length + 1} preguntas
              <button type="button" className="ml-auto text-primary hover:underline" onClick={() => setVista(t)}>Ver</button>
            </span>
          </div>
        ))}
      </div>
      <Modal wide open={vista !== null} onClose={() => setVista(null)} title={vista?.name ?? ""}
        description="Además se incluye la pregunta de satisfacción con la formación (escala 1-5)."
        footer={<Button onClick={() => { if (vista) onChange(vista); setVista(null); }}>Usar esta plantilla</Button>}>
        <ol className="flex flex-col gap-2 text-sm">
          {vista?.questions.map((q, i) => (
            <li key={i} className="rounded-lg border p-3">
              <p className="font-medium">{i + 1}. {q.text} {q.required && <span className="text-destructive">*</span>}</p>
              <p className="text-xs text-muted-foreground">
                {QUESTION_TYPE_LABELS[q.type]}{q.options.length ? ` · ${q.options.join(" · ")}` : ""}
              </p>
            </li>
          ))}
        </ol>
      </Modal>
    </div>
  );
}

const PREGUNTA_VACIA: TemplateQuestion = { text: "", type: "SINGLE_CHOICE", options: [], required: false };

interface BorradorPlantilla {
  name: string;
  description: string;
  questions: (TemplateQuestion & { optionsText: string })[];
}

const VACIA: BorradorPlantilla = { name: "", description: "", questions: [{ ...PREGUNTA_VACIA, optionsText: "" }] };

/** Constructor de plantillas propias. Se autoguarda en el navegador. */
function TemplateBuilder({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const [datos, setDatos, limpiarBorrador] = useBorrador<BorradorPlantilla>("plantilla-nueva", VACIA);
  const [errores, setErrores] = useState<Record<string, string>>({});

  const crear = useMutation({
    mutationFn: createTemplate,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: TEMPLATES_QUERY_KEY });
      toast.success("Plantilla guardada");
      limpiarBorrador();
      onClose();
    },
    onError: (e) => toast.error(apiErrorMessage(e)),
  });

  const conOpciones = (t: QuestionType) => t === "SINGLE_CHOICE" || t === "MULTIPLE_CHOICE";
  const cambiar = (i: number, cambio: Partial<BorradorPlantilla["questions"][number]>) =>
    setDatos((d) => ({ ...d, questions: d.questions.map((q, j) => (j === i ? { ...q, ...cambio } : q)) }));

  function enviar(e: FormEvent) {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (!datos.name.trim()) err.name = "Ponle un nombre a la plantilla";
    datos.questions.forEach((q, i) => {
      if (!q.text.trim()) err[`q${i}`] = "Escribe el enunciado";
      else if (conOpciones(q.type) && q.optionsText.split("\n").filter((o) => o.trim()).length < 2)
        err[`q${i}`] = "Agrega al menos 2 opciones (una por línea)";
    });
    setErrores(err);
    if (Object.keys(err).length) {
      toast.error("Revisa los campos marcados: no se perdió nada de lo que escribiste");
      return;
    }
    crear.mutate({
      name: datos.name.trim(),
      description: datos.description.trim() || undefined,
      questions: datos.questions.map(({ optionsText, ...q }) => ({
        ...q,
        options: conOpciones(q.type) ? optionsText.split("\n").map((o) => o.trim()).filter(Boolean) : [],
      })),
    });
  }

  return (
    <form onSubmit={enviar} noValidate className="flex flex-col gap-4 rounded-xl border border-primary/25 bg-muted/30 p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="t-name">Nombre *</Label>
          <Input id="t-name" maxLength={150} value={datos.name} aria-invalid={errores.name ? true : undefined}
            onChange={(e) => setDatos((d) => ({ ...d, name: e.target.value }))} placeholder="Seguimiento semestral" />
          {errores.name && <p className="text-xs text-destructive">{errores.name}</p>}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="t-desc">Descripción</Label>
          <Input id="t-desc" maxLength={1000} value={datos.description}
            onChange={(e) => setDatos((d) => ({ ...d, description: e.target.value }))} />
        </div>
      </div>

      <ol className="flex flex-col gap-3">
        {datos.questions.map((q, i) => (
          <li key={i} className={cn("grid gap-3 rounded-lg border bg-card p-3 sm:grid-cols-[1fr_180px_auto]", errores[`q${i}`] && "border-destructive/50")}>
            <Input aria-label={`Enunciado ${i + 1}`} placeholder={`Pregunta ${i + 1}`} maxLength={500} value={q.text}
              onChange={(e) => cambiar(i, { text: e.target.value })} />
            <NativeSelect aria-label="Tipo" className="w-full" value={q.type}
              onChange={(e) => cambiar(i, { type: e.target.value as QuestionType })}>
              {Object.entries(QUESTION_TYPE_LABELS).map(([v, l]) => <NativeSelectOption key={v} value={v}>{l}</NativeSelectOption>)}
            </NativeSelect>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 text-xs">
                <Checkbox checked={q.required} onCheckedChange={(v) => cambiar(i, { required: v })} />
                Obligatoria
              </label>
              <Button type="button" size="icon-sm" variant="ghost" aria-label="Quitar pregunta" disabled={datos.questions.length === 1}
                onClick={() => setDatos((d) => ({ ...d, questions: d.questions.filter((_, j) => j !== i) }))}>
                <Trash2 aria-hidden className="text-destructive" />
              </Button>
            </div>
            {conOpciones(q.type) && (
              <Textarea aria-label="Opciones" rows={3} placeholder="Una opción por línea" className="sm:col-span-3" value={q.optionsText}
                onChange={(e) => cambiar(i, { optionsText: e.target.value })} />
            )}
            {errores[`q${i}`] && <p className="text-xs text-destructive sm:col-span-3">{errores[`q${i}`]}</p>}
          </li>
        ))}
      </ol>

      <div className="flex flex-wrap justify-between gap-2">
        <Button type="button" variant="outline" size="sm"
          onClick={() => setDatos((d) => ({ ...d, questions: [...d.questions, { ...PREGUNTA_VACIA, optionsText: "" }] }))}>
          <Plus aria-hidden />
          Agregar pregunta
        </Button>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Cerrar</Button>
          <Button type="submit" disabled={crear.isPending}>{crear.isPending ? "Guardando..." : "Guardar plantilla"}</Button>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">El borrador se guarda solo en este navegador mientras escribes.</p>
    </form>
  );
}

/** Gestión de plantillas: lista, crear propias y eliminar. */
export function TemplateManager() {
  const queryClient = useQueryClient();
  const [creando, setCreando] = useState(false);
  const { data } = useQuery({ queryKey: TEMPLATES_QUERY_KEY, queryFn: fetchTemplates });
  const eliminar = useMutation({
    mutationFn: deleteTemplate,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: TEMPLATES_QUERY_KEY });
      toast.success("Plantilla eliminada");
    },
    onError: (e) => toast.error(apiErrorMessage(e)),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><LayoutTemplate aria-hidden className="size-4 text-primary" />Plantillas de encuesta</CardTitle>
        <CardDescription>
          Crea encuestas rápidas desde plantillas del sistema (satisfacción, empleabilidad, competencias) o guarda las tuyas.
        </CardDescription>
        {!creando && (
          <CardAction>
            <Button size="sm" variant="outline" onClick={() => setCreando(true)}><Plus aria-hidden />Nueva plantilla</Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {creando && <TemplateBuilder onClose={() => setCreando(false)} />}
        <ul className="grid gap-2 sm:grid-cols-2">
          {data?.map((t) => (
            <li key={t.id} className="flex items-start gap-3 rounded-lg border p-3 text-sm">
              <div className="flex flex-1 flex-col gap-1">
                <span className="font-medium">{t.name}</span>
                <span className="text-xs text-muted-foreground">{t.questions.length + 1} preguntas · {t.builtIn ? "Sistema" : "Propia"}</span>
              </div>
              {!t.builtIn && (
                <Button size="icon-sm" variant="ghost" aria-label={`Eliminar ${t.name}`} disabled={eliminar.isPending}
                  onClick={async () => {
                    const ok = await confirmar({ title: "Eliminar plantilla", description: `Se eliminará la plantilla «${t.name}». Las encuestas ya creadas con ella no cambian.`, confirmLabel: "Eliminar", destructive: true });
                    if (ok) eliminar.mutate(t.id);
                  }}>
                  <Trash2 aria-hidden className="text-destructive" />
                </Button>
              )}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

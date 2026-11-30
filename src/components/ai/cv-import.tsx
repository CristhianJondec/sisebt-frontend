"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Briefcase, Download, FileSpreadsheet, FileUp, Loader2, Sparkles, UserRound, Wrench } from "lucide-react";
import { EXCEL_ACCEPT, descargarPlantillaPersonal, leerExcelPersonal } from "@/lib/excel-import";
import { type ReactNode, useRef, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Modal } from "@/components/ui/modal";
import {
  AI_STATUS_QUERY_KEY,
  CV_ACCEPT,
  CV_MAX_MB,
  type CvDraft,
  fetchAiStatus,
  hayExtras,
  mergeExtras,
  nuevasExperiencias,
  parseCv,
} from "@/lib/ai";
import {
  DEGREE_LABELS,
  type GraduateProfile,
  MY_PROFILE_QUERY_KEY,
  addExperience,
  apiErrorMessage,
  formatDate,
  saveMyProfile,
  saveProfessional,
  toDateInput,
  uploadCvPdf,
} from "@/lib/graduates";
import { aProfessionalInput, extrasDesdePerfil } from "@/lib/profile-extras";

const ETIQUETAS: Record<keyof CvDraft["profile"], string> = {
  firstName: "Nombres",
  lastName: "Apellidos",
  dni: "DNI",
  phone: "Teléfono",
  birthDate: "Nacimiento",
  city: "Ciudad",
  studentCode: "Código",
  program: "Programa",
  admissionYear: "Ingreso",
  graduationDate: "Egreso",
  degree: "Grado",
};

function valor(campo: keyof CvDraft["profile"], v: string | number): string {
  if (campo === "degree") return DEGREE_LABELS[v as keyof typeof DEGREE_LABELS];
  if (campo === "birthDate" || campo === "graduationDate") return formatDate(String(v));
  return String(v);
}

/** Campos opcionales que se completan en un perfil existente si están vacíos. */
const OPCIONALES = ["phone", "birthDate", "city"] as const;
/** Campos que se pueden reemplazar si el archivo trae un valor distinto (DNI y código no: son la identidad). */
const REEMPLAZABLES = ["firstName", "lastName", "phone", "birthDate", "city", "program", "admissionYear", "graduationDate", "degree"] as const;

function actual(perfil: GraduateProfile, c: (typeof REEMPLAZABLES)[number]): string {
  if (c === "birthDate" || c === "graduationDate") return toDateInput(perfil[c]);
  return String(perfil[c] ?? "");
}

/** Campos donde el borrador trae un valor distinto al guardado (y el guardado no está vacío). */
export function camposDistintos(draft: CvDraft, perfil: GraduateProfile) {
  return REEMPLAZABLES.filter((c) => {
    const nuevo = draft.profile[c];
    if (nuevo === undefined || nuevo === "") return false;
    const previo = actual(perfil, c);
    return previo !== "" && previo.toLowerCase() !== String(nuevo).toLowerCase();
  });
}

function Seccion({ icon: Icon, titulo, children, control }: {
  icon: typeof Sparkles; titulo: string; children: ReactNode; control?: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2 rounded-xl border p-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-sm font-medium">
          <Icon aria-hidden className="size-4 text-primary" />
          {titulo}
        </h3>
        {control}
      </div>
      {children}
    </section>
  );
}

/**
 * Aplica las partes elegidas del borrador a un perfil YA guardado: completa
 * campos vacíos, suma datos profesionales y agrega experiencias nuevas.
 */
export async function aplicarBorrador(
  draft: CvDraft,
  perfil: GraduateProfile,
  opciones: { datos: boolean; extras: boolean; experiencias: boolean; reemplazar?: boolean },
  /** Si es un PDF y el perfil aún no tiene CV, se guarda también como CV. */
  archivo?: File,
): Promise<string[]> {
  const hecho: string[] = [];

  if (opciones.datos) {
    const faltantes = Object.fromEntries(
      OPCIONALES.filter((c) => !perfil[c] && draft.profile[c]).map((c) => [c, draft.profile[c]]),
    );
    const cambios = opciones.reemplazar
      ? Object.fromEntries(camposDistintos(draft, perfil).map((c) => [c, draft.profile[c]]))
      : {};
    if (Object.keys(faltantes).length > 0 || Object.keys(cambios).length > 0) {
      await saveMyProfile({
        dataConsent: true,
        firstName: perfil.firstName,
        lastName: perfil.lastName,
        dni: perfil.dni,
        phone: perfil.phone ?? undefined,
        birthDate: toDateInput(perfil.birthDate) || undefined,
        city: perfil.city ?? undefined,
        studentCode: perfil.studentCode,
        program: perfil.program,
        admissionYear: perfil.admissionYear,
        graduationDate: toDateInput(perfil.graduationDate),
        degree: perfil.degree,
        ...faltantes,
        ...cambios,
      });
      hecho.push(Object.keys(cambios).length ? "datos personales y académicos" : "datos de contacto");
    }
  }

  if (opciones.extras && hayExtras(draft.extras)) {
    await saveProfessional(aProfessionalInput(mergeExtras(extrasDesdePerfil(perfil), draft.extras)));
    hecho.push("datos profesionales");
  }

  if (opciones.experiencias) {
    const nuevas = nuevasExperiencias(draft.experiences, perfil.experiences);
    // En serie: el orden de alta queda igual al del CV.
    for (const e of nuevas) await addExperience(e);
    if (nuevas.length > 0) hecho.push(`${nuevas.length} experiencia${nuevas.length === 1 ? "" : "s"}`);
  }

  if (archivo?.type === "application/pdf" && !perfil.cvName) {
    await uploadCvPdf(archivo);
    hecho.push("tu CV en PDF");
  }

  return hecho;
}

interface CvImportProps {
  /** null = primer registro: el borrador rellena el formulario (onPrefill). */
  profile: GraduateProfile | null;
  onPrefill?: (draft: CvDraft) => void;
}

/** Tarjeta "Autocompletar con IA": sube el CV, muestra la vista previa y aplica. */
export function CvImport({ profile, onPrefill }: CvImportProps) {
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<CvDraft | null>(null);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [opciones, setOpciones] = useState({ datos: true, extras: true, experiencias: true, reemplazar: true });
  const excel = useRef<HTMLInputElement>(null);
  const [origen, setOrigen] = useState<"CV" | "Excel">("CV");
  const [leyendoExcel, setLeyendoExcel] = useState(false);
  const estado = useQuery({ queryKey: AI_STATUS_QUERY_KEY, queryFn: fetchAiStatus, staleTime: 5 * 60_000 });

  const leer = useMutation({
    mutationFn: parseCv,
    onSuccess: (d) => {
      setOrigen("CV");
      mostrar(d, "CV");
    },
    onError: (error) => toast.error(apiErrorMessage(error, "No se pudo analizar el CV")),
  });

  const aplicar = useMutation({
    mutationFn: (d: CvDraft) => aplicarBorrador(d, profile!, opciones, archivo ?? undefined),
    onSuccess: (hecho) => {
      void queryClient.invalidateQueries({ queryKey: MY_PROFILE_QUERY_KEY });
      toast.success(hecho.length ? `Se agregó: ${hecho.join(", ")}` : "Tu perfil ya tenía estos datos");
      setDraft(null);
    },
    onError: (error) => {
      // Lo aplicado antes del error ya quedó guardado: refrescamos igual.
      void queryClient.invalidateQueries({ queryKey: MY_PROFILE_QUERY_KEY });
      toast.error(apiErrorMessage(error));
    },
  });

  const iaActiva = estado.data?.enabled === true;

  function mostrar(d: CvDraft, o: "CV" | "Excel") {
    const vacio = Object.keys(d.profile).length === 0 && d.experiences.length === 0 && !hayExtras(d.extras);
    if (vacio) {
      toast.error(`No se encontraron datos en el ${o === "Excel" ? "Excel" : "archivo"}`, {
        description: "Revisa que el archivo tenga texto legible o usa la plantilla de Excel.",
      });
      return;
    }
    setDraft(d);
    setOpciones({ datos: true, extras: true, experiencias: true, reemplazar: true });
  }

  async function elegirExcel(file: File | undefined) {
    if (!file) return;
    setLeyendoExcel(true);
    try {
      const d = await leerExcelPersonal(file);
      setOrigen("Excel");
      setArchivo(null);
      mostrar(d, "Excel");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo leer el Excel");
    } finally {
      setLeyendoExcel(false);
    }
  }

  function elegir(file: File | undefined) {
    if (!file) return;
    if (file.size > CV_MAX_MB * 1024 * 1024) {
      toast.error(`El archivo supera los ${CV_MAX_MB} MB`);
      return;
    }
    setArchivo(file);
    leer.mutate(file);
  }

  function confirmar() {
    if (!draft) return;
    if (!profile) {
      onPrefill?.(draft);
      setDraft(null);
      toast.success(`Formulario completado con tu ${origen}`, {
        description: "Revisa los datos, acepta el consentimiento y guarda.",
      });
      return;
    }
    aplicar.mutate(draft);
  }

  const campos = draft
    ? (Object.entries(draft.profile) as [keyof CvDraft["profile"], string | number][])
    : [];
  const nuevas = draft && profile ? nuevasExperiencias(draft.experiences, profile.experiences) : draft?.experiences ?? [];
  const faltantes = profile ? OPCIONALES.filter((c) => !profile[c] && draft?.profile[c]) : [];
  const distintos = profile && draft ? camposDistintos(draft, profile) : [];
  const x = draft?.extras;

  const casilla = (clave: keyof typeof opciones, visible: boolean) =>
    profile && visible ? (
      <Label className="flex items-center gap-2 text-xs font-normal text-muted-foreground">
        <Checkbox checked={opciones[clave]} onCheckedChange={(v) => setOpciones((o) => ({ ...o, [clave]: v }))} />
        Aplicar
      </Label>
    ) : undefined;

  return (
    <>
      <Card className="border-primary/25 bg-gradient-to-br from-primary/[0.06] to-transparent">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles aria-hidden className="size-4 text-primary" />
            {profile ? "Actualiza tus datos desde un archivo" : "Autocompletar mi perfil"}
          </CardTitle>
          <CardDescription>
            {iaActiva
              ? <>Sube tu CV (PDF o foto, máx. {CV_MAX_MB} MB) y la IA llenará tu perfil, o usa la plantilla de Excel. </>
              : <>Descarga la plantilla de Excel, llénala y súbela para completar tu perfil de una vez. </>}
            Revisarás todo antes de guardar{profile ? " y puedes repetirlo cada vez que cambies de trabajo" : ""}.
            {iaActiva && " El CV se analiza con Google Gemini; si es un PDF y aún no tienes CV adjunto, se guarda como tu CV."}
          </CardDescription>
          <CardAction className="flex flex-wrap justify-end gap-2">
            <input ref={input} type="file" accept={CV_ACCEPT} className="hidden"
              onChange={(e) => { elegir(e.target.files?.[0]); e.target.value = ""; }} />
            <input ref={excel} type="file" accept={EXCEL_ACCEPT} className="hidden"
              onChange={(e) => { void elegirExcel(e.target.files?.[0]); e.target.value = ""; }} />
            <Button variant="ghost" size="sm" onClick={() => void descargarPlantillaPersonal()}>
              <Download aria-hidden />
              Plantilla Excel
            </Button>
            <Button variant="outline" onClick={() => excel.current?.click()} disabled={leyendoExcel}>
              {leyendoExcel ? <Loader2 aria-hidden className="animate-spin" /> : <FileSpreadsheet aria-hidden />}
              Subir Excel
            </Button>
            {iaActiva && (
              <Button onClick={() => input.current?.click()} disabled={leer.isPending}>
                {leer.isPending ? <Loader2 aria-hidden className="animate-spin" /> : <FileUp aria-hidden />}
                {leer.isPending ? "Analizando CV..." : "Subir CV"}
              </Button>
            )}
          </CardAction>
        </CardHeader>
      </Card>

      <Modal
        wide
        open={draft !== null}
        onClose={() => !aplicar.isPending && setDraft(null)}
        title={`Esto encontramos en tu ${origen}`}
        description={profile
          ? "Elige qué aplicar. Lo que falta se completa; lo que cambió se actualiza solo si lo marcas."
          : "Se rellenará el formulario de registro para que lo revises."}
        footer={
          <>
            <Button variant="outline" disabled={aplicar.isPending} onClick={() => setDraft(null)}>Cancelar</Button>
            <Button disabled={aplicar.isPending} onClick={confirmar}>
              {aplicar.isPending ? <Loader2 aria-hidden className="animate-spin" /> : <Sparkles aria-hidden />}
              {profile ? "Aplicar a mi perfil" : "Usar en el formulario"}
            </Button>
          </>
        }
      >
        {draft && (
          <div className="flex flex-col gap-3 text-sm">
            <Seccion icon={UserRound} titulo="Datos personales y académicos" control={casilla("datos", faltantes.length > 0 || distintos.length > 0)}>
              {campos.length === 0 ? (
                <p className="text-muted-foreground">No se detectaron datos personales.</p>
              ) : (
                <dl className="grid grid-cols-1 gap-x-4 gap-y-1.5 sm:grid-cols-2">
                  {campos.map(([c, v]) => {
                    const cambia = (distintos as string[]).includes(c);
                    const seAplica = !profile || (faltantes as string[]).includes(c) || (cambia && opciones.reemplazar);
                    return (
                      <div key={c} className={`flex justify-between gap-2 ${seAplica ? "" : "opacity-50"}`}>
                        <dt className="text-muted-foreground">{ETIQUETAS[c]}</dt>
                        <dd className="truncate text-right font-medium">
                          {cambia && profile && (
                            <span className="mr-1 font-normal text-muted-foreground line-through">
                              {valor(c, (c === "birthDate" || c === "graduationDate" ? toDateInput(profile[c]) : profile[c]) as string | number)}
                            </span>
                          )}
                          {valor(c, v)}
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              )}
              {profile && (
                <p className="text-xs text-muted-foreground">
                  {faltantes.length
                    ? "Se completarán teléfono, nacimiento o ciudad si los tienes vacíos. "
                    : ""}
                  {distintos.length === 0 && faltantes.length === 0 && "Tus datos personales ya coinciden: no se cambiarán."}
                </p>
              )}
              {profile && distintos.length > 0 && (
                <Label className="flex items-center gap-2 text-xs font-normal">
                  <Checkbox checked={opciones.reemplazar}
                    onCheckedChange={(v) => setOpciones((o) => ({ ...o, reemplazar: v, datos: v || faltantes.length > 0 ? true : o.datos }))} />
                  Actualizar {distintos.length} dato(s) que cambiaron (tachado = valor actual). El DNI y el código no se modifican.
                </Label>
              )}
            </Seccion>

            {x && hayExtras(x) && (
              <Seccion icon={Wrench} titulo="Datos profesionales" control={casilla("extras", true)}>
                {x.headline && <p className="font-medium">{x.headline}</p>}
                {x.summary && <p className="text-muted-foreground">{x.summary}</p>}
                {x.skills.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {x.skills.map((s) => <Badge key={s} variant="soft">{s}</Badge>)}
                  </div>
                )}
                {(x.languages.length > 0 || x.certifications.length > 0) && (
                  <p className="text-xs text-muted-foreground">
                    {[...x.languages, ...x.certifications].join(" · ")}
                  </p>
                )}
              </Seccion>
            )}

            <Seccion
              icon={Briefcase}
              titulo={`Experiencia laboral (${nuevas.length}${profile ? " nuevas" : ""})`}
              control={casilla("experiencias", nuevas.length > 0)}
            >
              {nuevas.length === 0 ? (
                <p className="text-muted-foreground">
                  {draft.experiences.length ? "Todas ya están registradas en tu perfil." : "No se detectaron experiencias."}
                </p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {nuevas.map((e) => (
                    <li key={`${e.company}-${e.position}-${e.startDate}`} className="flex flex-col">
                      <span className="font-medium">{e.position} · {e.company}</span>
                      <span className="text-xs text-muted-foreground">
                        {e.sector} · {formatDate(e.startDate)} – {e.isCurrent ? "Actualidad" : formatDate(e.endDate)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {!profile && nuevas.length > 0 && (
                <p className="text-xs text-muted-foreground">Se agregarán al guardar tu perfil, junto con los datos profesionales.</p>
              )}
            </Seccion>
          </div>
        )}
      </Modal>
    </>
  );
}

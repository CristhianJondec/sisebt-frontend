"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, History, Save, ShieldCheck } from "lucide-react";
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import {
  DEGREE_LABELS,
  type Degree,
  type GraduateProfile,
  MY_PROFILE_QUERY_KEY,
  type ProfileInput,
  PROGRAMAS,
  apiErrorMessage,
  saveMyProfile,
  toDateInput,
} from "@/lib/graduates";
import type { CvDraft } from "@/lib/ai";
import { useBorrador } from "@/lib/use-draft";

interface ProfileFormProps {
  /** Perfil existente (edición) o null (primer registro). */
  profile: GraduateProfile | null;
  onDone?: () => void;
  /** Datos leídos del CV o del Excel: se suman a lo ya escrito, sin borrarlo. */
  draft?: CvDraft["profile"];
}

type Errores = Partial<Record<keyof ProfileInput, string>>;

const ETIQUETAS: Partial<Record<keyof ProfileInput, string>> = {
  dataConsent: "consentimiento",
  firstName: "nombres",
  lastName: "apellidos",
  dni: "DNI",
  phone: "teléfono",
  studentCode: "código de estudiante",
  program: "programa",
  admissionYear: "año de ingreso",
  graduationDate: "fecha de egreso",
};

function inicial(profile: GraduateProfile | null): ProfileInput {
  return {
    // Si ya existe perfil, el consentimiento ya se aceptó antes (salvo perfiles importados).
    dataConsent: profile?.dataConsent ?? false,
    firstName: profile?.firstName ?? "",
    lastName: profile?.lastName ?? "",
    dni: profile?.dni ?? "",
    phone: profile?.phone ?? "",
    birthDate: toDateInput(profile?.birthDate),
    city: profile?.city ?? "",
    studentCode: profile?.studentCode ?? "",
    program: profile?.program ?? "",
    admissionYear: profile?.admissionYear ?? new Date().getFullYear() - 5,
    graduationDate: toDateInput(profile?.graduationDate),
    degree: profile?.degree ?? "BACHELOR",
  };
}

/** Los opcionales vacíos no se envían: el backend validaría "" como formato inválido. */
function limpiar(datos: ProfileInput): ProfileInput {
  return {
    ...datos,
    firstName: datos.firstName.trim(),
    lastName: datos.lastName.trim(),
    studentCode: datos.studentCode.trim(),
    program: datos.program.trim(),
    phone: datos.phone?.trim() || undefined,
    birthDate: datos.birthDate || undefined,
    city: datos.city?.trim() || undefined,
  };
}

function validar(d: ProfileInput): Errores {
  const e: Errores = {};
  if (!d.dataConsent) e.dataConsent = "Marca la casilla para aceptar el tratamiento de datos";
  if (!d.firstName.trim()) e.firstName = "Escribe tus nombres";
  if (!d.lastName.trim()) e.lastName = "Escribe tus apellidos";
  if (!/^\d{8}$/.test(d.dni)) e.dni = "El DNI tiene 8 dígitos";
  if (d.phone && !/^\+?\d{6,15}$/.test(d.phone.trim())) e.phone = "Entre 6 y 15 dígitos (puede empezar con +)";
  if (!/^[A-Za-z0-9-]{4,20}$/.test(d.studentCode.trim())) e.studentCode = "De 4 a 20 letras o números (si no lo recuerdas, usa tu DNI)";
  if (!d.program.trim()) e.program = "Elige o escribe tu programa";
  if (!Number.isInteger(d.admissionYear) || d.admissionYear < 1950 || d.admissionYear > 2100) e.admissionYear = "Año entre 1950 y 2100";
  if (!d.graduationDate) e.graduationDate = "Indica la fecha de egreso (si no recuerdas el día, usa el 1)";
  else if (Number(d.graduationDate.slice(0, 4)) < d.admissionYear) e.graduationDate = "No puede ser anterior al año de ingreso";
  return e;
}

/** Ubica en el campo correcto los conflictos que devuelve el backend. */
function errorDeApi(mensaje: string): Errores {
  const m = mensaje.toLowerCase();
  if (m.includes("dni")) return { dni: mensaje };
  if (m.includes("codigo") || m.includes("código")) return { studentCode: mensaje };
  if (m.includes("egreso")) return { graduationDate: mensaje };
  return {};
}

function Campo({ id, label, error, children, ayuda }: { id: string; label: string; error?: string; ayuda?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="flex items-center gap-1 text-xs text-destructive">
          <AlertCircle aria-hidden className="size-3.5" />
          {error}
        </p>
      ) : ayuda ? (
        <p className="text-xs text-muted-foreground">{ayuda}</p>
      ) : null}
    </div>
  );
}

export function ProfileForm({ profile, onDone, draft }: ProfileFormProps) {
  const queryClient = useQueryClient();
  const [datos, setDatos, limpiarBorrador, restaurado] = useBorrador<ProfileInput>(
    profile ? `perfil-${profile.id}` : "perfil-nuevo",
    inicial(profile),
  );
  const [errores, setErrores] = useState<Errores>({});
  const ultimoBorrador = useRef<string | null>(null);

  // El borrador del CV/Excel se suma a lo escrito: nunca vacía un campo.
  useEffect(() => {
    if (!draft) return;
    const json = JSON.stringify(draft);
    if (json === ultimoBorrador.current) return;
    ultimoBorrador.current = json;
    const conValor = Object.fromEntries(Object.entries(draft).filter(([, v]) => v !== undefined && v !== ""));
    setDatos((previo) => ({ ...previo, ...conValor }));
  }, [draft, setDatos]);

  const set = <K extends keyof ProfileInput>(campo: K, valor: ProfileInput[K]) => {
    setDatos((previo) => ({ ...previo, [campo]: valor }));
    if (errores[campo]) setErrores((e) => ({ ...e, [campo]: undefined }));
  };

  const mutacion = useMutation({
    mutationFn: saveMyProfile,
    onSuccess: (guardado) => {
      limpiarBorrador();
      queryClient.setQueryData(MY_PROFILE_QUERY_KEY, guardado);
      toast.success("Perfil guardado correctamente");
      onDone?.();
    },
    onError: (error) => {
      const mensaje = apiErrorMessage(error);
      setErrores((e) => ({ ...e, ...errorDeApi(mensaje) }));
      toast.error(mensaje, { description: "Tus datos siguen en el formulario: corrige y vuelve a guardar." });
    },
  });

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const encontrados = validar(datos);
    setErrores(encontrados);
    const campos = Object.keys(encontrados) as (keyof ProfileInput)[];
    if (campos.length > 0) {
      toast.error(`Falta completar: ${campos.map((c) => ETIQUETAS[c] ?? c).join(", ")}`, {
        description: "No se borró nada de lo que escribiste.",
      });
      document.getElementById(campos[0] === "dataConsent" ? "consent" : campos[0]!)?.focus();
      return;
    }
    mutacion.mutate(limpiar(datos));
  }

  const inv = (c: keyof ProfileInput) => (errores[c] ? { "aria-invalid": true, "aria-describedby": `${c}-error` } : {});
  const necesitaConsentimiento = !profile?.dataConsent;

  return (
    <form onSubmit={enviar} noValidate className="flex flex-col gap-6">
      {restaurado && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
          <History aria-hidden className="size-4 text-primary" />
          <span className="flex-1">Recuperamos lo que estabas escribiendo la última vez.</span>
          <Button type="button" size="sm" variant="ghost" onClick={() => { limpiarBorrador(); setDatos(inicial(profile)); }}>
            Descartar
          </Button>
        </div>
      )}

      {necesitaConsentimiento && (
        <Card className={errores.dataConsent ? "border-destructive/50 bg-destructive/[0.03]" : "border-primary/25 bg-primary/[0.03]"}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck aria-hidden className="size-4 text-primary" />
              Consentimiento de tratamiento de datos
            </CardTitle>
            <CardDescription>
              Conforme a la Ley N° 29733, Ley de Protección de Datos Personales, autorizas a la
              universidad a tratar tus datos personales, académicos y laborales con fines de
              seguimiento de egresados, encuestas, bolsa de trabajo y reportes institucionales.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <Label className="flex items-center gap-3 font-normal">
              <Checkbox id="consent" checked={datos.dataConsent} onCheckedChange={(marcado) => set("dataConsent", marcado)} />
              Acepto el tratamiento de mis datos personales
            </Label>
            {errores.dataConsent && <p role="alert" className="text-xs text-destructive">{errores.dataConsent}</p>}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="border-b">
          <CardTitle>Datos personales</CardTitle>
          <CardDescription>Información de contacto e identificación. Los campos con * son obligatorios.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5 sm:grid-cols-2">
          <Campo id="firstName" label="Nombres *" error={errores.firstName}>
            <Input id="firstName" maxLength={100} value={datos.firstName} autoComplete="given-name" {...inv("firstName")}
              onChange={(e) => set("firstName", e.target.value)} />
          </Campo>
          <Campo id="lastName" label="Apellidos *" error={errores.lastName}>
            <Input id="lastName" maxLength={100} value={datos.lastName} autoComplete="family-name" {...inv("lastName")}
              onChange={(e) => set("lastName", e.target.value)} />
          </Campo>
          <Campo id="dni" label="DNI *" error={errores.dni}>
            <Input id="dni" inputMode="numeric" maxLength={8} value={datos.dni} {...inv("dni")}
              onChange={(e) => set("dni", e.target.value.replace(/\D/g, ""))} />
          </Campo>
          <Campo id="phone" label="Teléfono" error={errores.phone} ayuda="Opcional, ayuda a que la escuela te contacte.">
            <Input id="phone" inputMode="tel" autoComplete="tel" value={datos.phone} {...inv("phone")}
              onChange={(e) => set("phone", e.target.value)} />
          </Campo>
          <Campo id="birthDate" label="Fecha de nacimiento" ayuda="Opcional.">
            <Input id="birthDate" type="date" value={datos.birthDate}
              onChange={(e) => set("birthDate", e.target.value)} />
          </Campo>
          <Campo id="city" label="Ciudad" ayuda="Opcional.">
            <Input id="city" maxLength={100} value={datos.city}
              onChange={(e) => set("city", e.target.value)} />
          </Campo>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b">
          <CardTitle>Datos académicos</CardTitle>
          <CardDescription>Tu formación en la escuela profesional.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5 sm:grid-cols-2">
          <Campo id="studentCode" label="Código de estudiante *" error={errores.studentCode}>
            <div className="flex gap-2">
              <Input id="studentCode" value={datos.studentCode} {...inv("studentCode")}
                onChange={(e) => set("studentCode", e.target.value)} />
              {!datos.studentCode && /^\d{8}$/.test(datos.dni) && (
                <Button type="button" variant="outline" size="sm" className="shrink-0" onClick={() => set("studentCode", datos.dni)}>
                  Usar mi DNI
                </Button>
              )}
            </div>
          </Campo>
          <Campo id="program" label="Programa / Escuela *" error={errores.program}>
            <Input id="program" maxLength={150} list="programas" value={datos.program} {...inv("program")}
              placeholder="Ingeniería de Sistemas" onChange={(e) => set("program", e.target.value)} />
            <datalist id="programas">
              {PROGRAMAS.map((p) => <option key={p} value={p} />)}
            </datalist>
          </Campo>
          <Campo id="admissionYear" label="Año de ingreso *" error={errores.admissionYear}>
            <Input id="admissionYear" type="number" min={1950} max={2100} value={datos.admissionYear} {...inv("admissionYear")}
              onChange={(e) => set("admissionYear", Number(e.target.value))} />
          </Campo>
          <Campo id="graduationDate" label="Fecha de egreso *" error={errores.graduationDate}>
            <Input id="graduationDate" type="date" value={datos.graduationDate} {...inv("graduationDate")}
              onChange={(e) => set("graduationDate", e.target.value)} />
          </Campo>
          <Campo id="degree" label="Grado *">
            <NativeSelect id="degree" className="w-full" value={datos.degree}
              onChange={(e) => set("degree", e.target.value as Degree)}>
              {Object.entries(DEGREE_LABELS).map(([valor, etiqueta]) => (
                <NativeSelectOption key={valor} value={valor}>{etiqueta}</NativeSelectOption>
              ))}
            </NativeSelect>
          </Campo>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <span className="mr-auto text-xs text-muted-foreground">Lo que escribes se guarda solo en este navegador hasta que guardes el perfil.</span>
        {profile && onDone && (
          <Button type="button" variant="outline" onClick={() => { limpiarBorrador(); onDone(); }}>
            Cancelar
          </Button>
        )}
        <Button type="submit" disabled={mutacion.isPending}>
          <Save aria-hidden />
          {mutacion.isPending ? "Guardando..." : "Guardar perfil"}
        </Button>
      </div>
    </form>
  );
}

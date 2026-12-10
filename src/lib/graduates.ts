import { AxiosError } from "axios";
import { apiClient } from "@/lib/api-client";

export type Degree = "BACHELOR" | "TITLED";
export type SalaryRange =
  | "UNDER_1000"
  | "FROM_1000_TO_2000"
  | "FROM_2000_TO_3500"
  | "FROM_3500_TO_5000"
  | "OVER_5000";
export type EmploymentStatus = "EMPLOYED" | "UNEMPLOYED" | "INDEPENDENT";
export type JobAvailability = "SEEKING" | "OPEN" | "UNAVAILABLE";

export const DEGREE_LABELS: Record<Degree, string> = {
  BACHELOR: "Bachiller",
  TITLED: "Titulado",
};

/**
 * Sugerencias del campo "Programa". Copia de PROGRAMAS del backend
 * (src/graduates/programs.ts), que además normaliza tildes y mayúsculas al guardar.
 */
export const PROGRAMAS = [
  "Ingeniería Civil",
  "Ingeniería de Materiales",
  "Ingeniería de Minas",
  "Ingeniería de Sistemas",
  "Ingeniería Industrial",
  "Ingeniería Mecánica",
  "Ingeniería Mecatrónica",
  "Ingeniería Metalúrgica",
] as const;

/** Debe coincidir con el enum SalaryRange del backend (lista fija). */
export const SALARY_RANGE_LABELS: Record<SalaryRange, string> = {
  UNDER_1000: "Menos de S/ 1,000",
  FROM_1000_TO_2000: "S/ 1,000 - 2,000",
  FROM_2000_TO_3500: "S/ 2,000 - 3,500",
  FROM_3500_TO_5000: "S/ 3,500 - 5,000",
  OVER_5000: "Más de S/ 5,000",
};

export const EMPLOYMENT_STATUS_LABELS: Record<EmploymentStatus, string> = {
  EMPLOYED: "Empleado",
  UNEMPLOYED: "Desempleado",
  INDEPENDENT: "Independiente",
};

export interface Experience {
  updatedAt?: string;
  id: string;
  company: string;
  position: string;
  sector: string;
  salaryRange: SalaryRange | null;
  startDate: string;
  endDate: string | null;
  isCurrent: boolean;
  isFirstJob: boolean;
  isSelfEmployed: boolean;
}

export interface GraduateProfile {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  dni: string;
  phone: string | null;
  birthDate: string | null;
  city: string | null;
  dataConsent: boolean;
  dataConsentAt: string;
  updatedAt?: string;
  studentCode: string;
  program: string;
  admissionYear: number;
  graduationDate: string;
  degree: Degree;
  // Perfil profesional
  headline: string | null;
  summary: string | null;
  linkedin: string | null;
  orcid: string | null;
  github: string | null;
  website: string | null;
  languages: string | null;
  skills: string[];
  certifications: string[];
  dois: string[];
  availability: JobAvailability | null;
  /** Data URL; llega null en el listado de egresados (solo viaja en el detalle). */
  photo: string | null;
  cvName: string | null;
  cvUploadedAt: string | null;
  experiences: Experience[];
  employmentStatus: EmploymentStatus;
  insertionMonths: number | null;
}

/** Perfil que ve una empresa de sus postulantes: sin datos sensibles (Ley 29733). */
export type PublicGraduateProfile = Omit<
  GraduateProfile,
  "dni" | "birthDate" | "studentCode" | "dataConsent" | "dataConsentAt"
>;

export interface ProfileInput {
  dataConsent: boolean;
  firstName: string;
  lastName: string;
  dni: string;
  phone?: string;
  birthDate?: string;
  city?: string;
  studentCode: string;
  program: string;
  admissionYear: number;
  graduationDate: string;
  degree: Degree;
}

export interface ProfessionalInput {
  headline?: string;
  summary?: string;
  linkedin?: string;
  orcid?: string;
  github?: string;
  website?: string;
  languages?: string;
  skills: string[];
  certifications: string[];
  dois: string[];
  availability: JobAvailability | null;
}

export type ExperienceInput = Omit<Experience, "id" | "salaryRange" | "endDate"> & {
  salaryRange?: SalaryRange;
  endDate?: string;
};

export interface GraduateFilters {
  search?: string;
  cohort?: number;
  employmentStatus?: EmploymentStatus;
}

export const MY_PROFILE_QUERY_KEY = ["graduates", "me"] as const;

/** null si el egresado aun no tiene perfil (404). */
export async function fetchMyProfile(): Promise<GraduateProfile | null> {
  try {
    const { data } = await apiClient.get<GraduateProfile>("/graduates/me");
    return data;
  } catch (error) {
    if (error instanceof AxiosError && error.response?.status === 404) return null;
    throw error;
  }
}

export async function saveMyProfile(input: ProfileInput): Promise<GraduateProfile> {
  const { data } = await apiClient.put<GraduateProfile>("/graduates/me", input);
  return data;
}

export async function saveProfessional(input: ProfessionalInput): Promise<GraduateProfile> {
  const { data } = await apiClient.put<GraduateProfile>("/graduates/me/professional", input);
  return data;
}

/** `null` elimina la foto. */
export async function savePhoto(photo: string | null): Promise<GraduateProfile> {
  const { data } = await apiClient.put<GraduateProfile>("/graduates/me/photo", { photo });
  return data;
}

export const CV_PDF_MAX_MB = 5;

export async function uploadCvPdf(file: File): Promise<GraduateProfile> {
  const form = new FormData();
  form.append("file", file);
  // Sin Content-Type: el navegador pone multipart con su boundary.
  const { data } = await apiClient.put<GraduateProfile>("/graduates/me/cv", form, {
    headers: { "Content-Type": undefined },
    timeout: 60_000,
  });
  return data;
}

export async function deleteCvPdf(): Promise<void> {
  await apiClient.delete("/graduates/me/cv");
}

/** De dónde se descarga el CV según quién lo mira. */
export type CvSource = "me" | { admin: string } | { company: string };

function rutaCv(source: CvSource): string {
  if (source === "me") return "/graduates/me/cv";
  return "admin" in source ? `/graduates/${source.admin}/cv` : `/graduates/${source.company}/public/cv`;
}

/** El endpoint exige el bearer: se baja como blob y se abre en otra pestaña. */
export async function openCv(source: CvSource): Promise<void> {
  const ventana = window.open("", "_blank");
  try {
    const { data } = await apiClient.get<Blob>(rutaCv(source), { responseType: "blob", timeout: 60_000 });
    const url = URL.createObjectURL(new Blob([data], { type: "application/pdf" }));
    if (ventana) ventana.location.href = url;
    else window.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (error) {
    ventana?.close();
    throw error;
  }
}

export async function addExperience(input: ExperienceInput): Promise<Experience> {
  const { data } = await apiClient.post<Experience>("/graduates/me/experiences", input);
  return data;
}

export async function updateExperience(id: string, input: ExperienceInput): Promise<Experience> {
  const { data } = await apiClient.put<Experience>(`/graduates/me/experiences/${id}`, input);
  return data;
}

export async function deleteExperience(id: string): Promise<void> {
  await apiClient.delete(`/graduates/me/experiences/${id}`);
}

export async function fetchGraduates(filters: GraduateFilters): Promise<GraduateProfile[]> {
  const { data } = await apiClient.get<GraduateProfile[]>("/graduates", { params: filters });
  return data;
}

export async function fetchGraduate(id: string): Promise<GraduateProfile> {
  const { data } = await apiClient.get<GraduateProfile>(`/graduates/${id}`);
  return data;
}

/** Solo responde si el egresado postuló a alguna oferta de la empresa. */
export async function fetchPublicGraduate(id: string): Promise<PublicGraduateProfile> {
  const { data } = await apiClient.get<PublicGraduateProfile>(`/graduates/${id}/public`);
  return data;
}

/** Las columnas son DATE: el backend responde ISO a medianoche UTC. */
export function toDateInput(iso: string | null | undefined): string {
  return iso ? iso.slice(0, 10) : "";
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "-";
  const [anio, mes, dia] = iso.slice(0, 10).split("-");
  return `${dia}/${mes}/${anio}`;
}

/** Extrae el mensaje del formato de error de Nest ({ message: string | string[] }). */
export function apiErrorMessage(error: unknown, fallback = "No se pudo contactar la API"): string {
  if (error instanceof AxiosError) {
    const mensaje = (error.response?.data as { message?: string | string[] } | undefined)?.message;
    if (Array.isArray(mensaje)) return mensaje.join(". ");
    if (mensaje) return mensaje;
  }
  // Errores del streaming de IA (lib/ai-stream): ya traen el mensaje del backend.
  if (error instanceof Error && error.name === "AiStreamError" && error.message) return error.message;
  return fallback;
}

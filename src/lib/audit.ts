import { apiClient } from "@/lib/api-client";
import { descargar, exportarReporteWord } from "@/lib/export-word";

export type AuditCategory = "EGRESADO" | "ENCUESTA" | "BOLSA" | "EVENTO" | "CUENTA" | "ACCESO" | "SEGUIMIENTO";

export const AUDIT_CATEGORY_LABELS: Record<AuditCategory, string> = {
  EGRESADO: "Actualización del egresado",
  ENCUESTA: "Encuestas",
  BOLSA: "Bolsa de trabajo",
  EVENTO: "Eventos",
  CUENTA: "Cuentas y usuarios",
  ACCESO: "Accesos",
  SEGUIMIENTO: "Acciones de seguimiento",
};

export const ROLE_LABELS: Record<string, string> = { ADMIN: "Administrador", GRADUATE: "Egresado", COMPANY: "Empresa" };

export interface AuditLogEntry {
  id: string;
  createdAt: string;
  actorEmail: string | null;
  actorRole: string | null;
  action: string;
  summary: string;
  category: AuditCategory;
}

export interface TrackingReport {
  generatedAt: string;
  totalGraduates: number;
  indicators: { key: string; label: string; value: number; total: number; percentage: number; method: string }[];
  cohorts: { cohort: number; graduates: number; updated12m: number; answeredSurvey: number; employed: number }[];
  activity: { month: string; updates: number; answers: number; logins: number }[];
  categories: { category: AuditCategory; label: string; count: number }[];
  surveys: { published12m: number; avgResponseRate: number | null };
  events: { held12m: number; registrations12m: number };
  stale: { id: string; name: string; email: string; program: string; cohort: number; lastUpdate: string; daysWithoutUpdate: number }[];
  recent: AuditLogEntry[];
}

export interface AuditFilters {
  category?: AuditCategory;
  from?: string;
  to?: string;
}

export const TRACKING_QUERY_KEY = ["audit", "tracking"] as const;

export async function fetchTracking(): Promise<TrackingReport> {
  const { data } = await apiClient.get<TrackingReport>("/audit/tracking");
  return data;
}

export async function fetchAuditLog(f: AuditFilters): Promise<AuditLogEntry[]> {
  const params = Object.fromEntries(Object.entries({ ...f, take: 500 }).filter(([, v]) => v));
  const { data } = await apiClient.get<AuditLogEntry[]>("/audit", { params });
  return data;
}

export async function sendReminders(profileIds?: string[]): Promise<{ sent: number }> {
  const { data } = await apiClient.post<{ sent: number }>("/audit/reminders", { profileIds });
  return data;
}

export const MES = (m: string) => {
  const [y, mm] = m.split("-");
  return new Date(Number(y), Number(mm) - 1, 1).toLocaleDateString("es-PE", { month: "short", year: "2-digit" });
};

const fecha = (iso: string) => new Date(iso).toLocaleString("es-PE");

/** Lectura (interpretación) del informe para pantalla, Word y Excel. */
export function lecturaSeguimiento(t: TrackingReport): string[] {
  const ind = Object.fromEntries(t.indicators.map((i) => [i.key, i]));
  const al12 = ind.updated12m?.percentage ?? 0;
  return [
    `Se hace seguimiento a ${t.totalGraduates} egresados registrados. El ${al12}% actualizó sus datos en los últimos 12 meses${al12 >= 70 ? ", una cobertura adecuada" : al12 >= 40 ? ", una cobertura intermedia" : ", una cobertura baja que conviene reforzar"}.`,
    `${ind.survey?.percentage ?? 0}% respondió al menos una encuesta; en el último año se aplicaron ${t.surveys.published12m} encuesta(s)${t.surveys.avgResponseRate !== null ? ` con una tasa de respuesta promedio de ${t.surveys.avgResponseRate}%` : ""}.`,
    `${ind.employment?.percentage ?? 0}% tiene trayectoria laboral registrada y ${ind.contact?.percentage ?? 0}% tiene teléfono de contacto.`,
    `En los últimos 12 meses se realizaron ${t.events.held12m} evento(s) con ${t.events.registrations12m} inscripciones.`,
    t.stale.length
      ? `${t.stale.length} egresado(s) llevan más de un año sin actualizar: son el grupo prioritario para recordatorios.`
      : "Todos los egresados activos actualizaron sus datos en el último año.",
  ];
}

export function exportarSeguimientoWord(t: TrackingReport, log: AuditLogEntry[]): void {
  exportarReporteWord({
    titulo: "Informe de seguimiento de egresados",
    subtitulo: `Evidencia para auditoría y acreditación · datos al ${fecha(t.generatedAt)}`,
    nombreArchivo: `informe-seguimiento-${new Date().toISOString().slice(0, 10)}.doc`,
    secciones: [
      { titulo: "1. Resumen", lectura: lecturaSeguimiento(t) },
      {
        titulo: "2. Indicadores de seguimiento",
        tabla: { columnas: ["Indicador", "Egresados", "Total", "%"], filas: t.indicators.map((i) => [i.label, i.value, i.total, `${i.percentage}%`]) },
        metodo: t.indicators.map((i) => `${i.label}: ${i.method}`).join(" "),
      },
      {
        titulo: "3. Cobertura por promoción",
        tabla: {
          columnas: ["Promoción", "Egresados", "Actualizados (12 m)", "Respondieron encuesta", "Con empleo actual"],
          filas: t.cohorts.map((c) => [c.cohort, c.graduates, c.updated12m, c.answeredSurvey, c.employed]),
        },
        metodo: "Por año de egreso: cuántos actualizaron su perfil en el último año, cuántos respondieron al menos una encuesta y cuántos tienen una experiencia laboral actual.",
      },
      {
        titulo: "4. Actividad mensual (bitácora)",
        tabla: { columnas: ["Mes", "Actualizaciones de egresados", "Respuestas a encuestas", "Inicios de sesión"], filas: t.activity.map((a) => [MES(a.month), a.updates, a.answers, a.logins]) },
        metodo: "Conteo de acciones registradas automáticamente por el sistema en la bitácora de auditoría.",
      },
      {
        titulo: "5. Egresados sin actualizar en más de 12 meses",
        tabla: { columnas: ["Egresado", "Correo", "Promoción", "Última actualización", "Días"], filas: t.stale.map((x) => [x.name, x.email, x.cohort, new Date(x.lastUpdate).toLocaleDateString("es-PE"), x.daysWithoutUpdate]) },
      },
      {
        titulo: "6. Bitácora de acciones",
        tabla: { columnas: ["Fecha", "Usuario", "Rol", "Categoría", "Acción"], filas: log.map((l) => [fecha(l.createdAt), l.actorEmail ?? "—", ROLE_LABELS[l.actorRole ?? ""] ?? "—", AUDIT_CATEGORY_LABELS[l.category], l.summary]) },
        metodo: "Cada escritura relevante (perfil, experiencia, encuestas, bolsa, eventos, cuentas, accesos) queda registrada con fecha, usuario y rol. No se puede editar desde la aplicación.",
      },
    ],
  });
}

export async function exportarSeguimientoExcel(t: TrackingReport, log: AuditLogEntry[]): Promise<void> {
  const { default: ExcelJS } = await import("exceljs");
  const libro = new ExcelJS.Workbook();
  libro.creator = "SISEBT";
  type Hoja = ReturnType<typeof libro.addWorksheet>;
  const cabecera = (h: Hoja) => {
    const f = h.getRow(1);
    f.font = { bold: true, color: { argb: "FFFFFFFF" } };
    f.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0E7490" } };
    h.views = [{ state: "frozen", ySplit: 1 }];
  };
  const hoja = (nombre: string, columnas: { header: string; width: number }[], filas: (string | number)[][]) => {
    const h = libro.addWorksheet(nombre);
    h.columns = columnas;
    filas.forEach((f) => h.addRow(f));
    cabecera(h);
  };
  hoja("Indicadores", [{ header: "Indicador", width: 44 }, { header: "Egresados", width: 12 }, { header: "Total", width: 10 }, { header: "%", width: 8 }, { header: "Cómo se calcula", width: 90 }],
    t.indicators.map((i) => [i.label, i.value, i.total, i.percentage, i.method]));
  hoja("Interpretación", [{ header: "Lectura", width: 140 }], lecturaSeguimiento(t).map((l) => [l]));
  hoja("Por promoción", [{ header: "Promoción", width: 12 }, { header: "Egresados", width: 12 }, { header: "Actualizados 12m", width: 18 }, { header: "Respondieron encuesta", width: 22 }, { header: "Con empleo actual", width: 18 }],
    t.cohorts.map((c) => [c.cohort, c.graduates, c.updated12m, c.answeredSurvey, c.employed]));
  hoja("Sin actualizar", [{ header: "Egresado", width: 32 }, { header: "Correo", width: 32 }, { header: "Programa", width: 28 }, { header: "Promoción", width: 11 }, { header: "Última actualización", width: 20 }, { header: "Días", width: 8 }],
    t.stale.map((x) => [x.name, x.email, x.program, x.cohort, new Date(x.lastUpdate).toLocaleDateString("es-PE"), x.daysWithoutUpdate]));
  hoja("Bitácora", [{ header: "Fecha", width: 22 }, { header: "Usuario", width: 32 }, { header: "Rol", width: 14 }, { header: "Categoría", width: 26 }, { header: "Acción", width: 60 }],
    log.map((l) => [fecha(l.createdAt), l.actorEmail ?? "—", ROLE_LABELS[l.actorRole ?? ""] ?? "—", AUDIT_CATEGORY_LABELS[l.category], l.summary]));
  const buffer = await libro.xlsx.writeBuffer();
  descargar(buffer, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", `informe-seguimiento-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

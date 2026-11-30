import type { CvDraft } from "@/lib/ai";
import { descargar } from "@/lib/export-word";
import { PROGRAMAS } from "@/lib/graduates";

/**
 * Lectura de Excel/CSV en el navegador (sin IA): el egresado o el admin
 * descargan una plantilla, la llenan y la suben. Los encabezados se
 * reconocen aunque cambien tildes, mayúsculas o el orden de las columnas.
 */

export const EXCEL_ACCEPT =
  ".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv";

type Campo =
  | "email" | "firstName" | "lastName" | "dni" | "studentCode" | "program" | "admissionYear"
  | "graduationDate" | "degree" | "phone" | "city" | "birthDate" | "company" | "position"
  | "sector" | "jobStartDate" | "jobEndDate" | "isCurrent" | "isSelfEmployed" | "headline" | "summary"
  | "skills" | "languages" | "certifications" | "linkedin" | "github" | "website";

const normal = (t: string) =>
  t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

const ALIAS: Record<Campo, string[]> = {
  email: ["correo", "email", "correo electronico", "e mail", "mail", "correo institucional"],
  firstName: ["nombres", "nombre"],
  lastName: ["apellidos", "apellido", "apellido paterno y materno"],
  dni: ["dni", "documento", "nro documento", "numero de documento", "doc identidad"],
  studentCode: ["codigo", "codigo de estudiante", "codigo universitario", "codigo de matricula", "cod estudiante"],
  program: ["programa", "escuela", "carrera", "programa escuela", "escuela profesional"],
  admissionYear: ["ano de ingreso", "anio de ingreso", "ingreso", "ano ingreso"],
  graduationDate: ["fecha de egreso", "egreso", "fecha egreso", "ano de egreso", "promocion"],
  degree: ["grado", "grado academico"],
  phone: ["telefono", "celular", "movil", "telefono celular"],
  city: ["ciudad", "distrito", "residencia"],
  birthDate: ["fecha de nacimiento", "nacimiento"],
  company: ["empresa actual", "empresa", "centro de trabajo", "institucion donde trabaja"],
  position: ["cargo actual", "cargo", "puesto"],
  sector: ["sector", "rubro"],
  jobStartDate: ["inicio empleo", "fecha de inicio", "fecha inicio", "inicio", "fecha inicio empleo"],
  jobEndDate: ["fecha de fin", "fecha fin", "fin"],
  isCurrent: ["actual", "trabajo actual", "vigente"],
  isSelfEmployed: ["independiente", "cuenta propia"],
  headline: ["titular", "titular profesional", "perfil"],
  summary: ["resumen", "resumen profesional", "sobre mi"],
  skills: ["habilidades", "competencias", "skills"],
  languages: ["idiomas"],
  certifications: ["certificaciones", "cursos"],
  linkedin: ["linkedin"],
  github: ["github"],
  website: ["web", "sitio web", "portafolio", "pagina web"],
};

const MAPA = new Map<string, Campo>(
  (Object.entries(ALIAS) as [Campo, string[]][]).flatMap(([campo, alias]) => alias.map((a) => [a, campo])),
);

type Valor = string | number | Date | null;
type Fila = Partial<Record<Campo, Valor>>;

/** exceljs devuelve objetos para hipervínculos, fórmulas y texto enriquecido. */
function celda(v: unknown): Valor {
  if (v === null || v === undefined) return null;
  if (v instanceof Date || typeof v === "number" || typeof v === "string") return v;
  if (typeof v === "boolean") return v ? "sí" : "no";
  if (typeof v === "object") {
    const o = v as { text?: unknown; result?: unknown; richText?: { text: string }[]; hyperlink?: string };
    if (o.richText) return o.richText.map((r) => r.text).join("");
    if (o.text !== undefined) return celda(o.text);
    if (o.result !== undefined) return celda(o.result);
    if (o.hyperlink) return o.hyperlink;
  }
  return String(v);
}

function parseCsv(texto: string): string[][] {
  const sep = (texto.split("\n")[0] ?? "").split(";").length > (texto.split("\n")[0] ?? "").split(",").length ? ";" : ",";
  const filas: string[][] = [];
  let fila: string[] = [];
  let actual = "";
  let comillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]!;
    if (comillas) {
      if (c === '"' && texto[i + 1] === '"') { actual += '"'; i++; }
      else if (c === '"') comillas = false;
      else actual += c;
    } else if (c === '"') comillas = true;
    else if (c === sep) { fila.push(actual); actual = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && texto[i + 1] === "\n") i++;
      fila.push(actual); filas.push(fila); fila = []; actual = "";
    } else actual += c;
  }
  if (actual || fila.length) { fila.push(actual); filas.push(fila); }
  return filas.filter((f) => f.some((x) => x.trim()));
}

/** Hojas del archivo como matrices (la primera fila son los encabezados). */
async function leerHojas(file: File): Promise<{ nombre: string; filas: Valor[][] }[]> {
  if (file.name.toLowerCase().endsWith(".csv") || file.type === "text/csv") {
    return [{ nombre: "csv", filas: parseCsv((await file.text()).replace(/^﻿/, "")) }];
  }
  const { default: ExcelJS } = await import("exceljs");
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.load(await file.arrayBuffer());
  return libro.worksheets.map((h) => {
    const filas: Valor[][] = [];
    h.eachRow({ includeEmpty: false }, (row) => {
      const valores = (row.values as unknown[]).slice(1).map(celda);
      filas.push(valores);
    });
    return { nombre: h.name, filas };
  });
}

/** Convierte una hoja en filas con claves conocidas; ignora columnas extra. */
function aFilas(filas: Valor[][]): { filas: Fila[]; reconocidas: Campo[] } {
  // La fila de encabezados es la primera que reconoce al menos 2 columnas.
  const idx = filas.findIndex((f) => f.filter((c) => typeof c === "string" && MAPA.has(normal(c))).length >= 2);
  if (idx < 0) return { filas: [], reconocidas: [] };
  const columnas = filas[idx]!.map((c) => (typeof c === "string" ? MAPA.get(normal(c)) : undefined));
  const salida = filas.slice(idx + 1).map((f) => {
    const o: Fila = {};
    columnas.forEach((campo, i) => {
      const v = f[i];
      if (campo && v !== null && v !== undefined && String(v).trim() !== "") o[campo] = v;
    });
    return o;
  }).filter((o) => Object.keys(o).length > 0);
  return { filas: salida, reconocidas: columnas.filter((c): c is Campo => !!c) };
}

const txt = (v: Valor | undefined) =>
  v === null || v === undefined ? "" : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).trim();

/** Acepta fechas de Excel, dd/mm/aaaa, aaaa-mm-dd o solo el año. */
function fecha(v: Valor | undefined): string | undefined {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "number" && v > 1900 && v < 2100) return `${v}-01-01`;
  if (typeof v === "number" && v > 20000) {
    // Número de serie de Excel.
    return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10);
  }
  const t = txt(v);
  const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t);
  if (dmy) return `${dmy[3]}-${dmy[2]!.padStart(2, "0")}-${dmy[1]!.padStart(2, "0")}`;
  const ymd = /^(\d{4})(?:[-/](\d{1,2}))?(?:[-/](\d{1,2}))?$/.exec(t);
  if (ymd) return `${ymd[1]}-${(ymd[2] ?? "1").padStart(2, "0")}-${(ymd[3] ?? "1").padStart(2, "0")}`;
  return undefined;
}

const siNo = (v: Valor | undefined) => /^(s|si|sí|x|1|true|verdadero|yes)$/i.test(txt(v));
const lista = (v: Valor | undefined) => txt(v).split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);

// ------------------------------------------------------------ admin (masivo)

export interface FilaImportacion {
  fila: number;
  datos: Record<string, string>;
  errores: string[];
}

const OBLIGATORIOS: [Campo, string][] = [
  ["email", "correo"], ["firstName", "nombres"], ["lastName", "apellidos"], ["dni", "DNI"],
  ["program", "programa"], ["graduationDate", "fecha de egreso"],
];

/** Lee el Excel del admin y valida cada fila (el backend vuelve a validar). */
export async function leerExcelEgresados(file: File): Promise<{ filas: FilaImportacion[]; reconocidas: string[] }> {
  const hojas = await leerHojas(file);
  const mejor = hojas.map((h) => aFilas(h.filas)).sort((a, b) => b.reconocidas.length - a.reconocidas.length)[0];
  if (!mejor || mejor.filas.length === 0) {
    throw new Error("No se reconocieron columnas. Usa la plantilla o encabezados como Correo, Nombres, Apellidos, DNI.");
  }
  const filas = mejor.filas.map((f, i) => {
    const datos: Record<string, string> = {};
    for (const [k, v] of Object.entries(f) as [Campo, Valor][]) {
      datos[k] = k === "graduationDate" || k === "jobStartDate" || k === "birthDate" ? (fecha(v) ?? txt(v)) : txt(v);
    }
    if (datos.dni) datos.dni = datos.dni.replace(/\D/g, "").padStart(8, "0");
    const errores = OBLIGATORIOS.filter(([k]) => !datos[k]).map(([, l]) => `falta ${l}`);
    if (datos.dni && !/^\d{8}$/.test(datos.dni)) errores.push("DNI debe tener 8 dígitos");
    if (datos.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(datos.email)) errores.push("correo inválido");
    return { fila: i + 2, datos, errores };
  });
  return { filas, reconocidas: mejor.reconocidas };
}

const COLUMNAS_ADMIN = [
  "Correo", "Nombres", "Apellidos", "DNI", "Código de estudiante", "Programa", "Año de ingreso", "Fecha de egreso",
  "Grado", "Teléfono", "Ciudad", "Empresa actual", "Cargo actual", "Sector", "Inicio empleo",
];

async function plantilla(nombre: string, hojas: { nombre: string; columnas: string[]; ejemplo: (string | number)[]; notas?: string[] }[]) {
  const { default: ExcelJS } = await import("exceljs");
  const libro = new ExcelJS.Workbook();
  for (const h of hojas) {
    const hoja = libro.addWorksheet(h.nombre);
    hoja.addRow(h.columnas);
    hoja.addRow(h.ejemplo);
    hoja.columns.forEach((c) => { c.width = 20; });
    const cab = hoja.getRow(1);
    cab.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cab.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0E7490" } };
    hoja.getRow(2).font = { italic: true, color: { argb: "FF64748B" } };
    hoja.views = [{ state: "frozen", ySplit: 1 }];
  }
  const ayuda = libro.addWorksheet("Instrucciones");
  ayuda.columns = [{ width: 110 }];
  [
    "Cómo llenar esta plantilla",
    "• La fila 2 es un ejemplo: reemplázala por tus datos (o bórrala).",
    "• Obligatorios: Correo, Nombres, Apellidos, DNI (8 dígitos), Programa y Fecha de egreso.",
    "• Fechas: dd/mm/aaaa o aaaa-mm-dd. Si solo sabes el año, escribe el año.",
    "• Grado: Bachiller o Titulado. Actual / Independiente: Sí o No.",
    `• Programas sugeridos: ${PROGRAMAS.join(", ")}.`,
    "• Puedes agregar o quitar columnas opcionales; el sistema reconoce los encabezados aunque cambien tildes o mayúsculas.",
    ...hojas.flatMap((h) => h.notas ?? []),
  ].forEach((l, i) => { ayuda.addRow([l]).font = i === 0 ? { bold: true, size: 13 } : {}; });
  const buffer = await libro.xlsx.writeBuffer();
  descargar(buffer, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", nombre);
}

export function descargarPlantillaEgresados() {
  return plantilla("plantilla-egresados-sisebt.xlsx", [{
    nombre: "Egresados",
    columnas: COLUMNAS_ADMIN,
    ejemplo: ["ana.perez@unitru.edu.pe", "Ana María", "Pérez Ruiz", "71234567", "1023456789", "Ingeniería de Sistemas", 2016, "15/12/2021", "Bachiller", "987654321", "Trujillo", "Andina Soft", "Desarrolladora", "Tecnología", "01/03/2022"],
    notas: ["• Las cuentas nuevas reciben una contraseña temporal que el sistema muestra al terminar; el egresado la cambia al entrar y confirma el consentimiento de datos."],
  }]);
}

export function descargarPlantillaPersonal() {
  return plantilla("mis-datos-sisebt.xlsx", [
    {
      nombre: "Mis datos",
      columnas: ["Nombres", "Apellidos", "DNI", "Código de estudiante", "Programa", "Año de ingreso", "Fecha de egreso", "Grado", "Teléfono", "Ciudad", "Fecha de nacimiento", "Titular profesional", "Resumen", "Habilidades", "Idiomas", "Certificaciones", "LinkedIn", "GitHub", "Sitio web"],
      ejemplo: ["Ana María", "Pérez Ruiz", "71234567", "1023456789", "Ingeniería de Sistemas", 2016, "15/12/2021", "Bachiller", "987654321", "Trujillo", "20/05/1998", "Desarrolladora full stack", "Ingeniera con experiencia en...", "React, Node.js, SQL", "Inglés intermedio", "AWS Cloud Practitioner", "", "", ""],
    },
    {
      nombre: "Experiencia",
      columnas: ["Empresa", "Cargo", "Sector", "Fecha de inicio", "Fecha de fin", "Actual", "Independiente"],
      ejemplo: ["Andina Soft", "Desarrolladora", "Tecnología", "01/03/2022", "", "Sí", "No"],
      notas: ["• Hoja Experiencia: una fila por empleo. Si es tu trabajo actual escribe Sí en «Actual» y deja vacía la fecha de fin."],
    },
  ]);
}

// --------------------------------------------------------- egresado (propio)

/** Lee la plantilla personal y la convierte en el mismo borrador que el CV. */
export async function leerExcelPersonal(file: File): Promise<CvDraft> {
  const hojas = await leerHojas(file);
  const leidas = hojas.map((h) => ({ nombre: normal(h.nombre), ...aFilas(h.filas) }));
  const hojaExp = leidas.find((h) => h.nombre.startsWith("experiencia") || (h.reconocidas.includes("company") && !h.reconocidas.includes("dni")));
  const hojaDatos = leidas.find((h) => h !== hojaExp && h.filas.length > 0);
  const d: Fila = hojaDatos?.filas[0] ?? {};
  if (!hojaDatos && !hojaExp) throw new Error("No se reconocieron columnas. Descarga la plantilla y vuelve a intentarlo.");

  const profile: CvDraft["profile"] = {};
  const set = <K extends keyof CvDraft["profile"]>(k: K, v: CvDraft["profile"][K] | undefined | "") => {
    if (v !== undefined && v !== "") profile[k] = v as CvDraft["profile"][K];
  };
  set("firstName", txt(d.firstName));
  set("lastName", txt(d.lastName));
  const dni = txt(d.dni).replace(/\D/g, "");
  if (/^\d{7,8}$/.test(dni)) set("dni", dni.padStart(8, "0"));
  const phone = txt(d.phone).replace(/[^\d+]/g, "");
  if (/^\+?\d{6,15}$/.test(phone)) set("phone", phone);
  set("city", txt(d.city));
  set("birthDate", fecha(d.birthDate));
  const code = txt(d.studentCode);
  if (/^[A-Za-z0-9-]{4,20}$/.test(code)) set("studentCode", code);
  set("program", txt(d.program));
  const ingreso = Number(txt(d.admissionYear));
  if (Number.isInteger(ingreso) && ingreso > 1950 && ingreso < 2100) set("admissionYear", ingreso);
  set("graduationDate", fecha(d.graduationDate));
  if (d.degree) set("degree", /^(tit|ing)/i.test(txt(d.degree)) ? "TITLED" : "BACHELOR");

  const filasExp = hojaExp ? hojaExp.filas : d.company ? [d] : [];
  const experiences: CvDraft["experiences"] = filasExp
    .map((e) => {
      const startDate = fecha(e.jobStartDate);
      const isCurrent = e.isCurrent !== undefined ? siNo(e.isCurrent) : !e.jobEndDate;
      const endDate = isCurrent ? undefined : fecha(e.jobEndDate);
      return {
        company: txt(e.company),
        position: txt(e.position),
        sector: txt(e.sector) || "Otro",
        startDate: startDate ?? "",
        ...(endDate ? { endDate } : {}),
        isCurrent,
        isSelfEmployed: siNo(e.isSelfEmployed),
      };
    })
    .filter((e) => e.company && e.position && e.startDate);

  return {
    profile,
    extras: {
      headline: txt(d.headline),
      summary: txt(d.summary),
      skills: lista(d.skills).slice(0, 20),
      languages: lista(d.languages).slice(0, 10),
      certifications: lista(d.certifications).slice(0, 15),
      linkedin: txt(d.linkedin),
      github: txt(d.github),
      website: txt(d.website),
    },
    experiences,
  };
}

export async function descargarCredenciales(cred: { email: string; name: string; temporaryPassword: string }[]) {
  const { default: ExcelJS } = await import("exceljs");
  const libro = new ExcelJS.Workbook();
  const h = libro.addWorksheet("Credenciales");
  h.columns = [{ header: "Egresado", width: 34 }, { header: "Correo", width: 34 }, { header: "Contraseña temporal", width: 22 }];
  cred.forEach((c) => h.addRow([c.name, c.email, c.temporaryPassword]));
  h.getRow(1).font = { bold: true };
  h.addRow([]);
  h.addRow(["Entrega cada contraseña al egresado: deberá cambiarla al iniciar sesión."]);
  const buffer = await libro.xlsx.writeBuffer();
  descargar(buffer, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", `credenciales-egresados-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

import { descargar, exportarReporteWord } from "@/lib/export-word";
import { leerDistribucion } from "@/lib/insight";
import { QUESTION_TYPE_LABELS, type QuestionSummary, type SurveyResults, audienceLabel } from "@/lib/surveys";

const CIAN = "FF0E7490";

/** Explicabilidad de cada tipo de pregunta. */
export function metodoPregunta(q: QuestionSummary): string {
  switch (q.type) {
    case "SCALE":
      return "Escala 1-5. Se cuenta cuántos egresados eligieron cada valor; el porcentaje es sobre quienes respondieron la pregunta y el promedio es la media aritmética de los valores.";
    case "MULTIPLE_CHOICE":
      return "Opción múltiple: cada egresado puede marcar varias opciones, por eso los porcentajes (sobre quienes respondieron) pueden sumar más de 100%.";
    case "SINGLE_CHOICE":
      return "Opción única: porcentaje de egresados que eligió cada opción sobre el total que respondió la pregunta.";
    default:
      return "Respuesta abierta: se listan los textos tal como los escribieron los egresados. El análisis de temas lo hace el informe con IA.";
  }
}

export function lecturaPregunta(q: QuestionSummary): string[] {
  if (q.type === "TEXT") {
    return q.texts.length
      ? [`${q.texts.length} egresado(s) escribieron una respuesta. Usa el informe con IA para agruparlas por tema y sentimiento.`]
      : ["Nadie respondió esta pregunta abierta."];
  }
  const lineas = leerDistribucion(
    q.options.map((o) => ({ label: o.option, value: o.count, percentage: o.percentage })),
    "elecciones",
  );
  if (q.average !== null) {
    lineas.unshift(
      `Promedio ${q.average.toFixed(2)} de 5: ${q.average >= 4 ? "valoración favorable" : q.average >= 3 ? "valoración intermedia, con margen de mejora" : "valoración desfavorable, conviene revisar este aspecto"}.`,
    );
    const altos = q.options.filter((o) => o.option === "4" || o.option === "5").reduce((s, o) => s + o.percentage, 0);
    lineas.push(`${Math.round(altos)}% eligió 4 o 5 (satisfechos o muy satisfechos).`);
  }
  return lineas;
}

export async function exportarResultadosExcel(r: SurveyResults): Promise<void> {
  const { default: ExcelJS } = await import("exceljs");
  const libro = new ExcelJS.Workbook();
  libro.creator = "SISEBT";
  const resumen = libro.addWorksheet("Resumen");
  resumen.columns = [{ width: 34 }, { width: 50 }];
  resumen.addRow([r.survey.title]).font = { bold: true, size: 14, color: { argb: CIAN } };
  resumen.addRow([`Periodo ${r.survey.period} · ${audienceLabel(r.survey.targetCohort)}`]);
  resumen.addRow([]);
  for (const [k, v] of [
    ["Egresados elegibles", r.eligible],
    ["Respuestas", r.responses],
    ["Tasa de respuesta", `${r.responseRate}%`],
  ] as const) {
    const f = resumen.addRow([k, v]);
    f.getCell(1).font = { bold: true };
  }

  const detalle = libro.addWorksheet("Resultados");
  detalle.columns = [
    { header: "N.°", key: "n", width: 6 },
    { header: "Pregunta", key: "pregunta", width: 50 },
    { header: "Tipo", key: "tipo", width: 16 },
    { header: "Opción / respuesta", key: "opcion", width: 50 },
    { header: "Cantidad", key: "cantidad", width: 10 },
    { header: "%", key: "pct", width: 8 },
    { header: "Promedio", key: "promedio", width: 10 },
  ];
  r.questions.forEach((q, i) => {
    if (q.type === "TEXT") {
      for (const t of q.texts) detalle.addRow({ n: i + 1, pregunta: q.text, tipo: QUESTION_TYPE_LABELS[q.type], opcion: t });
      if (!q.texts.length) detalle.addRow({ n: i + 1, pregunta: q.text, tipo: QUESTION_TYPE_LABELS[q.type], opcion: "(sin respuestas)" });
    } else {
      for (const o of q.options) {
        detalle.addRow({
          n: i + 1, pregunta: q.text, tipo: QUESTION_TYPE_LABELS[q.type], opcion: o.option,
          cantidad: o.count, pct: o.percentage, promedio: q.average ?? "",
        });
      }
    }
  });
  const h = detalle.getRow(1);
  h.font = { bold: true, color: { argb: "FFFFFFFF" } };
  h.fill = { type: "pattern", pattern: "solid", fgColor: { argb: CIAN } };
  detalle.views = [{ state: "frozen", ySplit: 1 }];

  const interp = libro.addWorksheet("Interpretación");
  interp.columns = [{ header: "Pregunta", width: 50 }, { header: "Interpretación", width: 90 }, { header: "Cómo se calcula", width: 70 }];
  for (const q of r.questions) interp.addRow([q.text, lecturaPregunta(q).join(" "), metodoPregunta(q)]);
  interp.getRow(1).font = { bold: true };

  const buffer = await libro.xlsx.writeBuffer();
  descargar(buffer, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    `resultados-encuesta-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function exportarResultadosWord(r: SurveyResults): void {
  exportarReporteWord({
    titulo: `Resultados: ${r.survey.title}`,
    subtitulo: `Periodo ${r.survey.period} · ${audienceLabel(r.survey.targetCohort)} · ${r.responses} respuestas de ${r.eligible} elegibles (${r.responseRate}%)`,
    nombreArchivo: `resultados-encuesta-${new Date().toISOString().slice(0, 10)}.doc`,
    secciones: r.questions.map((q, i) => ({
      titulo: `${i + 1}. ${q.text}`,
      parrafos: [`${QUESTION_TYPE_LABELS[q.type]} · ${q.answered} respuesta(s)${q.average !== null ? ` · promedio ${q.average.toFixed(2)} / 5` : ""}`],
      tabla:
        q.type === "TEXT"
          ? { columnas: ["Respuesta"], filas: q.texts.map((t) => [t]) }
          : { columnas: ["Opción", "Cantidad", "%"], filas: q.options.map((o) => [o.option, o.count, `${o.percentage}%`]) },
      lectura: lecturaPregunta(q),
      metodo: metodoPregunta(q),
    })),
  });
}

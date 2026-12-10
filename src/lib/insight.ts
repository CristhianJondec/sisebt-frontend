import { streamAi } from "@/lib/ai-stream";

export interface Insight {
  interpretation: string;
  explanation: string;
  keyPoints: string[];
  recommendations: string[];
  caveats: string;
}

/** Lo que describe una figura o tabla para interpretarla y explicarla. */
export interface FigureSpec {
  title: string;
  description?: string;
  /** Explicabilidad: de dónde salen los datos y cómo se calcula. */
  method: string;
  /** Datos tal como se ven (se envían a la IA si el usuario lo pide). */
  data: Record<string, unknown>;
  /** Lectura automática (sin IA). Si falta y hay `items`, se calcula. */
  reading?: string[];
}

/** Respuesta en streaming: los parciales tienen la forma final con textos a medias. */
export function streamFigureInsight(spec: FigureSpec, onPartial: (p: Insight) => void, signal?: AbortSignal) {
  return streamAi<Insight, Insight>(
    "/ai/insight/stream",
    { title: spec.title, description: spec.description, method: spec.method, data: spec.data },
    onPartial,
    signal,
  );
}

interface Item {
  label: string;
  value: number;
  percentage?: number;
}

const pct = (n: number, total: number) => (total ? Math.round((n / total) * 1000) / 10 : 0);

/**
 * Interpretación determinista de una distribución (barras): siempre está
 * disponible, aunque la IA esté apagada o sin cuota.
 */
export function leerDistribucion(items: Item[], unidad = "registros"): string[] {
  const total = items.reduce((s, i) => s + i.value, 0);
  if (total === 0) return ["Todavía no hay datos para esta figura."];
  const orden = [...items].sort((a, b) => b.value - a.value);
  const [primero, segundo] = orden;
  const share = (i: Item) => i.percentage ?? pct(i.value, total);
  const lineas: string[] = [];

  lineas.push(`Se consideran ${total} ${unidad} en ${items.length} categorías.`);
  if (primero) {
    lineas.push(`La categoría predominante es «${primero.label}» con ${primero.value} (${share(primero)}%).`);
  }
  if (segundo && segundo.value > 0) {
    const brecha = Math.round((share(primero!) - share(segundo)) * 10) / 10;
    lineas.push(
      brecha < 10
        ? `Le sigue de cerca «${segundo.label}» (${share(segundo)}%): la distribución es equilibrada entre ambas.`
        : `Le sigue «${segundo.label}» (${share(segundo)}%), ${brecha} puntos por debajo.`,
    );
  }
  const top2 = share(primero!) + (segundo ? share(segundo) : 0);
  if (items.length > 3 && top2 >= 75) {
    lineas.push(`Alta concentración: las dos primeras categorías suman ${Math.round(top2)}% del total.`);
  }
  const vacias = items.filter((i) => i.value === 0).map((i) => i.label);
  if (vacias.length) lineas.push(`Sin casos: ${vacias.join(", ")}.`);
  if (total < 10) lineas.push("Hay menos de 10 casos: tómalo como referencia, no como tendencia.");
  return lineas;
}

/** Lectura de una serie temporal o por promoción (columnas en orden). */
export function leerSerie(items: Item[], unidad = "egresados"): string[] {
  const total = items.reduce((s, i) => s + i.value, 0);
  if (total === 0) return ["Todavía no hay datos para esta figura."];
  const max = items.reduce((a, b) => (b.value > a.value ? b : a));
  const conDatos = items.filter((i) => i.value > 0);
  const lineas = [`Total: ${total} ${unidad}. El valor más alto está en ${max.label} (${max.value}).`];
  if (conDatos.length >= 2) {
    const primero = conDatos[0]!;
    const ultimo = conDatos[conDatos.length - 1]!;
    const cambio = ultimo.value - primero.value;
    lineas.push(
      cambio === 0
        ? `Entre ${primero.label} y ${ultimo.label} el volumen se mantiene estable.`
        : `Entre ${primero.label} y ${ultimo.label} el volumen ${cambio > 0 ? "aumenta" : "disminuye"} en ${Math.abs(cambio)}.`,
    );
  }
  const vacios = items.filter((i) => i.value === 0).map((i) => i.label);
  if (vacios.length) lineas.push(`Periodos sin registros: ${vacios.join(", ")}. Puede indicar baja cobertura del seguimiento en esos años.`);
  return lineas;
}

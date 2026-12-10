"use client";

import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Calculator, Lightbulb, ListChecks, Loader2, Sparkles, Target } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Caret, Generando } from "@/components/ai/streaming";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { AI_STATUS_QUERY_KEY, fetchAiStatus } from "@/lib/ai";
import { apiErrorMessage } from "@/lib/graduates";
import { useAiStream } from "@/lib/ai-stream";
import { type FigureSpec, type Insight, leerDistribucion, streamFigureInsight } from "@/lib/insight";

function Bloque({ icon: Icon, titulo, children }: { icon: typeof Sparkles; titulo: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="flex items-center gap-2 text-sm font-medium">
        <Icon aria-hidden className="size-4 text-primary" />
        {titulo}
      </h3>
      <div className="pl-6 text-sm text-muted-foreground">{children}</div>
    </section>
  );
}

function Lista({ items }: { items: string[] }) {
  return (
    <ul className="flex flex-col gap-1.5">
      {items.map((t, i) => <li key={i} className="list-disc">{t}</li>)}
    </ul>
  );
}

type Fila = { label: string; value: number; percentage?: number };

function esFilas(v: unknown): v is Fila[] {
  return Array.isArray(v) && v.every((x) => x && typeof x === "object" && "label" in x && "value" in x);
}

/**
 * Botón "Interpretar" para cualquier figura o tabla. Muestra:
 * - Lectura automática (reglas, siempre disponible).
 * - Cómo se calcula (explicabilidad: fuente y fórmula).
 * - Interpretación y explicación con IA (Gemini), bajo demanda.
 */
export function FigureInsight({ spec, label = "Interpretar" }: { spec: FigureSpec; label?: string }) {
  const [abierto, setAbierto] = useState(false);
  const estado = useQuery({ queryKey: AI_STATUS_QUERY_KEY, queryFn: fetchAiStatus, staleTime: 5 * 60_000 });
  const ia = useAiStream<Insight, Insight>((_, onPartial, signal) => streamFigureInsight(spec, onPartial, signal));
  const generando = ia.isPending && ia.parcial !== null;
  // El parcial tiene la misma forma que el final, con textos a medio escribir.
  const analisis = ia.data ?? (generando ? ia.parcial : null);

  const filas = esFilas(spec.data.items) ? spec.data.items : null;
  const lectura = spec.reading ?? (filas ? leerDistribucion(filas) : []);
  const total = filas?.reduce((s, f) => s + f.value, 0) ?? 0;

  return (
    <>
      <Button variant="ghost" size="sm" className="text-primary print:hidden" onClick={() => setAbierto(true)}
        aria-label={`${label}: ${spec.title}`}>
        <Lightbulb aria-hidden />
        {label}
      </Button>

      <Modal wide open={abierto} onClose={() => setAbierto(false)} title={spec.title}
        description="Interpretación (qué significa) y explicación (cómo se obtuvo) de esta figura.">
        <div className="flex flex-col gap-5">
          {lectura.length > 0 && (
            <Bloque icon={ListChecks} titulo="Lectura automática">
              <Lista items={lectura} />
            </Bloque>
          )}

          <Bloque icon={Calculator} titulo="¿Cómo se calcula? (explicabilidad)">
            <p>{spec.method}</p>
          </Bloque>

          {filas && filas.length > 0 && (
            <details className="rounded-lg border bg-muted/30 px-3 py-2 text-sm">
              <summary className="cursor-pointer font-medium">Datos utilizados</summary>
              <table className="mt-2 w-full text-left tabular-nums">
                <thead className="text-xs text-muted-foreground">
                  <tr><th className="py-1">Categoría</th><th className="py-1 text-right">Valor</th><th className="py-1 text-right">%</th></tr>
                </thead>
                <tbody>
                  {filas.map((f) => (
                    <tr key={f.label} className="border-t">
                      <td className="py-1">{f.label}</td>
                      <td className="py-1 text-right">{f.value}</td>
                      <td className="py-1 text-right">{f.percentage ?? (total ? Math.round((f.value / total) * 100) : 0)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          )}

          <section className="flex flex-col gap-3 rounded-xl border border-primary/25 bg-primary/[0.04] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-medium">
                <Sparkles aria-hidden className="size-4 text-primary" />
                Análisis con inteligencia artificial
              </h3>
              {estado.data?.enabled && (
                <Button size="sm" onClick={() => ia.mutate()} disabled={ia.isPending}>
                  {ia.isPending ? <Loader2 aria-hidden className="animate-spin" /> : <Sparkles aria-hidden />}
                  {ia.isPending ? "Analizando..." : ia.data ? "Volver a generar" : "Generar con IA"}
                </Button>
              )}
            </div>

            {!estado.data?.enabled && (
              <p className="text-sm text-muted-foreground">
                La IA no está configurada en el servidor (falta GEMINI_API_KEY). La lectura automática y la explicación
                del cálculo siguen disponibles.
              </p>
            )}
            {ia.isError && <p className="text-sm text-destructive">{apiErrorMessage(ia.error, "No se pudo generar el análisis")}</p>}
            {ia.isPending && !generando && <Generando texto="Leyendo los datos de la figura..." />}
            {!ia.data && !ia.isPending && estado.data?.enabled && (
              <p className="text-sm text-muted-foreground">
                La IA lee los mismos datos de la figura y redacta qué significan, por qué salen así y qué hacer.
              </p>
            )}

            {analisis && (
              <div className="flex flex-col gap-4" aria-busy={generando}>
                <Bloque icon={Lightbulb} titulo="Interpretación">
                  <p className="text-foreground/90">
                    {analisis.interpretation}
                    {generando && !analisis.explanation && <Caret />}
                  </p>
                </Bloque>
                {(analisis.explanation || !generando) && (
                  <Bloque icon={Calculator} titulo="Explicación">
                    <p>
                      {analisis.explanation}
                      {generando && analisis.keyPoints.length === 0 && <Caret />}
                    </p>
                  </Bloque>
                )}
                {analisis.keyPoints.length > 0 && (
                  <Bloque icon={ListChecks} titulo="Puntos clave"><Lista items={analisis.keyPoints} /></Bloque>
                )}
                {analisis.recommendations.length > 0 && (
                  <Bloque icon={Target} titulo="Recomendaciones"><Lista items={analisis.recommendations} /></Bloque>
                )}
                {analisis.caveats && (
                  <Bloque icon={AlertTriangle} titulo="Limitaciones"><p>{analisis.caveats}</p></Bloque>
                )}
                {generando ? (
                  <Generando />
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Generado con Google Gemini a partir de los datos mostrados. Revísalo antes de usarlo en un informe oficial.
                  </p>
                )}
              </div>
            )}
          </section>
        </div>
      </Modal>
    </>
  );
}

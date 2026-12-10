"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellRing, FileSpreadsheet, FileType, History, Printer, ShieldCheck, UserX } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { BarList, ColumnChart, StatCard } from "@/components/dashboard/charts";
import { FigureInsight } from "@/components/insight/figure-insight";
import { PageHeader } from "@/components/layout/page-header";
import { RequireRole } from "@/components/require-role";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { confirmar } from "@/components/ui/confirm-dialog";
import { Pagination } from "@/components/ui/pagination";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  AUDIT_CATEGORY_LABELS,
  type AuditCategory,
  type AuditFilters,
  MES,
  ROLE_LABELS,
  TRACKING_QUERY_KEY,
  exportarSeguimientoExcel,
  exportarSeguimientoWord,
  fetchAuditLog,
  fetchTracking,
  lecturaSeguimiento,
  sendReminders,
} from "@/lib/audit";
import { apiErrorMessage } from "@/lib/graduates";
import { leerDistribucion, leerSerie } from "@/lib/insight";
import { usePagination } from "@/lib/use-pagination";

function Auditoria() {
  const queryClient = useQueryClient();
  const [filtros, setFiltros] = useState<AuditFilters>({});
  const informe = useQuery({ queryKey: TRACKING_QUERY_KEY, queryFn: fetchTracking });
  const bitacora = useQuery({
    queryKey: ["audit", "log", filtros],
    queryFn: () => fetchAuditLog(filtros),
    placeholderData: keepPreviousData,
  });

  const recordar = useMutation({
    mutationFn: (ids?: string[]) => sendReminders(ids),
    onSuccess: ({ sent }) => {
      toast.success(sent ? `Recordatorio enviado a ${sent} egresado(s)` : "No había egresados a quienes avisar");
      void queryClient.invalidateQueries({ queryKey: ["audit"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e)),
  });

  const paginaLog = usePagination(bitacora.data ?? [], JSON.stringify(filtros));
  const paginaStale = usePagination(informe.data?.stale ?? []);

  if (informe.isPending) return <LoadingState label="Preparando el informe de seguimiento..." />;
  if (informe.isError) return <ErrorState>{apiErrorMessage(informe.error)}</ErrorState>;

  const t = informe.data;
  const log = bitacora.data ?? [];
  const ind = Object.fromEntries(t.indicators.map((i) => [i.key, i]));
  const actividad = t.activity.map((a) => ({ label: MES(a.month), value: a.updates + a.answers }));

  const figuras = {
    indicadores: {
      title: "Indicadores de seguimiento",
      description: `${t.totalGraduates} egresados registrados`,
      method: t.indicators.map((i) => `${i.label}: ${i.method}`).join(" "),
      data: { items: t.indicators.map((i) => ({ label: i.label, value: i.value, percentage: i.percentage })), total: t.totalGraduates },
      reading: lecturaSeguimiento(t),
    },
    promociones: {
      title: "Cobertura del seguimiento por promoción",
      description: "Por año de egreso",
      method: "Para cada promoción: egresados registrados, cuántos actualizaron su perfil en los últimos 12 meses, cuántos respondieron al menos una encuesta y cuántos tienen un empleo actual registrado.",
      data: { filas: t.cohorts },
      reading: t.cohorts.length
        ? t.cohorts
            .map((c) => ({ ...c, cobertura: c.graduates ? Math.round((c.updated12m / c.graduates) * 100) : 0 }))
            .sort((a, b) => a.cobertura - b.cobertura)
            .slice(0, 3)
            .map((c) => `Promoción ${c.cohort}: ${c.cobertura}% actualizado en 12 meses (${c.updated12m} de ${c.graduates}).`)
            .concat("Las promociones con menor cobertura son las prioritarias para campañas de actualización.")
        : ["Sin promociones registradas."],
    },
    actividad: {
      title: "Actividad de los egresados (12 meses)",
      description: "Actualizaciones de perfil y respuestas a encuestas por mes",
      method: "Suma mensual de acciones registradas en la bitácora: cambios del egresado en su perfil, experiencia, CV o foto, más las respuestas enviadas a encuestas. La bitácora empezó a registrarse con esta versión del sistema.",
      data: { items: actividad, detalle: t.activity },
      reading: leerSerie(actividad, "acciones"),
    },
    categorias: {
      title: "Acciones registradas por categoría",
      description: "Desde que se activó la bitácora",
      method: "Cada escritura relevante del sistema se guarda con fecha, usuario y rol. Aquí se agrupan por categoría.",
      data: { items: t.categories.map((c) => ({ label: c.label, value: c.count })) },
      reading: leerDistribucion(t.categories.map((c) => ({ label: c.label, value: c.count })), "acciones"),
    },
    bitacora: {
      title: "Bitácora de acciones",
      description: "Registro cronológico (más reciente primero)",
      method: "Se registra automáticamente al guardar: el usuario no puede editar ni borrar estos registros desde la aplicación.",
      data: { items: Object.entries(log.reduce<Record<string, number>>((acc, l) => ({ ...acc, [AUDIT_CATEGORY_LABELS[l.category]]: (acc[AUDIT_CATEGORY_LABELS[l.category]] ?? 0) + 1 }), {})).map(([label, value]) => ({ label, value })) },
    },
  };

  return (
    <>
      <PageHeader
        title="Auditoría y seguimiento"
        description="Evidencia de cómo la dirección sigue a sus egresados: cobertura, participación, acciones y bitácora."
        actions={
          <>
            <Button variant="outline" onClick={() => void exportarSeguimientoExcel(t, log).then(() => toast.success("Excel descargado"))}>
              <FileSpreadsheet aria-hidden />
              Excel
            </Button>
            <Button variant="outline" onClick={() => { exportarSeguimientoWord(t, log); toast.success("Documento Word descargado"); }}>
              <FileType aria-hidden />
              Word
            </Button>
            <Button variant="outline" onClick={() => window.print()}>
              <Printer aria-hidden />
              PDF
            </Button>
          </>
        }
      />

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Seguimiento vigente" icon={ShieldCheck} value={`${ind.updated12m?.percentage ?? 0}%`}
          hint={`${ind.updated12m?.value ?? 0} de ${t.totalGraduates} actualizados en 12 meses`} />
        <StatCard label="Participación" icon={History} value={`${ind.survey?.percentage ?? 0}%`}
          hint="Respondieron al menos una encuesta" />
        <StatCard label="Encuestas (12 m)" icon={History} value={t.surveys.published12m}
          hint={t.surveys.avgResponseRate !== null ? `Respuesta promedio ${t.surveys.avgResponseRate}%` : "Sin encuestas en el periodo"} />
        <StatCard label="Sin actualizar" icon={UserX} value={t.stale.length} hint="Más de 12 meses" />
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Lectura del informe</CardTitle>
          <CardDescription>Interpretación automática a partir de los datos actuales</CardDescription>
          <CardAction><FigureInsight spec={figuras.indicadores} /></CardAction>
        </CardHeader>
        <CardContent>
          <ul className="flex flex-col gap-2 text-sm">
            {lecturaSeguimiento(t).map((l) => (
              <li key={l} className="flex gap-3"><span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" />{l}</li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <section className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Indicadores de seguimiento</CardTitle>
            <CardDescription>Porcentaje sobre {t.totalGraduates} egresados</CardDescription>
            <CardAction><FigureInsight spec={figuras.indicadores} /></CardAction>
          </CardHeader>
          <CardContent>
            <BarList items={t.indicators.map((i) => ({ label: i.label, value: i.value, percentage: i.percentage }))} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Actividad de los egresados</CardTitle>
            <CardDescription>Actualizaciones y respuestas por mes (12 meses)</CardDescription>
            <CardAction><FigureInsight spec={figuras.actividad} /></CardAction>
          </CardHeader>
          <CardContent>
            <ColumnChart items={actividad} showValues />
          </CardContent>
        </Card>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Cobertura por promoción</CardTitle>
          <CardDescription>Qué tan al día está cada promoción</CardDescription>
          <CardAction><FigureInsight spec={figuras.promociones} /></CardAction>
        </CardHeader>
        <CardContent>
          {t.cohorts.length === 0 ? (
            <p className="text-sm text-muted-foreground">Sin egresados registrados.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Promoción</TableHead>
                  <TableHead className="text-right">Egresados</TableHead>
                  <TableHead className="text-right">Actualizados (12 m)</TableHead>
                  <TableHead className="text-right">Respondieron encuesta</TableHead>
                  <TableHead className="text-right">Con empleo actual</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {t.cohorts.map((c) => (
                  <TableRow key={c.cohort}>
                    <TableCell className="font-medium">{c.cohort}</TableCell>
                    <TableCell className="text-right tabular-nums">{c.graduates}</TableCell>
                    <TableCell className="text-right tabular-nums">{c.updated12m} <span className="text-xs text-muted-foreground">({c.graduates ? Math.round((c.updated12m / c.graduates) * 100) : 0}%)</span></TableCell>
                    <TableCell className="text-right tabular-nums">{c.answeredSurvey}</TableCell>
                    <TableCell className="text-right tabular-nums">{c.employed}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Egresados sin actualizar en más de 12 meses</CardTitle>
          <CardDescription>Envíales un aviso dentro de la plataforma: queda registrado en la bitácora como acción de seguimiento.</CardDescription>
          {t.stale.length > 0 && (
            <CardAction>
              <Button size="sm" disabled={recordar.isPending}
                onClick={async () => {
                  const ok = await confirmar({
                    title: "Enviar recordatorios",
                    description: `${t.stale.length} egresado(s) recibirán un aviso para actualizar su perfil. Quedará registrado en la bitácora.`,
                    confirmLabel: "Enviar a todos",
                  });
                  if (ok) recordar.mutate(undefined);
                }}>
                <BellRing aria-hidden />
                Recordar a todos ({t.stale.length})
              </Button>
            </CardAction>
          )}
        </CardHeader>
        <CardContent>
          {t.stale.length === 0 ? (
            <EmptyState icon={ShieldCheck} title="Todos están al día" description="Ningún egresado activo lleva más de un año sin actualizar." className="border-0" />
          ) : (
            <div className="-mx-(--card-spacing) -mb-(--card-spacing) [&_td:first-child]:pl-(--card-spacing) [&_th:first-child]:pl-(--card-spacing) [&_td:last-child]:pr-(--card-spacing)">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Egresado</TableHead>
                    <TableHead>Promoción</TableHead>
                    <TableHead>Última actualización</TableHead>
                    <TableHead className="text-right">Días</TableHead>
                    <TableHead className="w-10" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginaStale.items.map((x) => (
                    <TableRow key={x.id}>
                      <TableCell>
                        <span className="block font-medium">{x.name}</span>
                        <span className="text-xs text-muted-foreground">{x.email}</span>
                      </TableCell>
                      <TableCell>{x.cohort}</TableCell>
                      <TableCell>{new Date(x.lastUpdate).toLocaleDateString("es-PE")}</TableCell>
                      <TableCell className="text-right tabular-nums">{x.daysWithoutUpdate}</TableCell>
                      <TableCell>
                        <Button size="icon-sm" variant="ghost" aria-label={`Recordar a ${x.name}`} disabled={recordar.isPending}
                          onClick={() => recordar.mutate([x.id])}>
                          <BellRing aria-hidden />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <Pagination pagination={paginaStale} noun={["egresado", "egresados"]} />
            </div>
          )}
        </CardContent>
      </Card>

      <section className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Acciones por categoría</CardTitle>
            <CardDescription>Total registrado en la bitácora</CardDescription>
            <CardAction><FigureInsight spec={figuras.categorias} /></CardAction>
          </CardHeader>
          <CardContent>
            <BarList items={t.categories.map((c) => ({ label: c.label, value: c.count }))} />
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Bitácora de acciones</CardTitle>
            <CardDescription>Quién hizo qué y cuándo</CardDescription>
            <CardAction><FigureInsight spec={figuras.bitacora} /></CardAction>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="grid gap-3 sm:grid-cols-3 print:hidden">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="a-cat">Categoría</Label>
                <NativeSelect id="a-cat" className="w-full" value={filtros.category ?? ""}
                  onChange={(e) => setFiltros((f) => ({ ...f, category: (e.target.value || undefined) as AuditCategory | undefined }))}>
                  <NativeSelectOption value="">Todas</NativeSelectOption>
                  {(Object.keys(AUDIT_CATEGORY_LABELS) as AuditCategory[]).map((c) => (
                    <NativeSelectOption key={c} value={c}>{AUDIT_CATEGORY_LABELS[c]}</NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="a-desde">Desde</Label>
                <Input id="a-desde" type="date" value={filtros.from ?? ""} onChange={(e) => setFiltros((f) => ({ ...f, from: e.target.value || undefined }))} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="a-hasta">Hasta</Label>
                <Input id="a-hasta" type="date" min={filtros.from} value={filtros.to ?? ""} onChange={(e) => setFiltros((f) => ({ ...f, to: e.target.value || undefined }))} />
              </div>
            </div>
            {bitacora.isError ? (
              <ErrorState>{apiErrorMessage(bitacora.error)}</ErrorState>
            ) : log.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                {bitacora.isPending ? "Cargando..." : "Sin acciones registradas para estos filtros."}
              </p>
            ) : (
              <div className="-mx-(--card-spacing) -mb-(--card-spacing) [&_td:first-child]:pl-(--card-spacing) [&_th:first-child]:pl-(--card-spacing) [&_td:last-child]:pr-(--card-spacing)">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Fecha</TableHead>
                      <TableHead>Usuario</TableHead>
                      <TableHead>Acción</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginaLog.items.map((l) => (
                      <TableRow key={l.id}>
                        <TableCell className="whitespace-nowrap text-xs tabular-nums">{new Date(l.createdAt).toLocaleString("es-PE")}</TableCell>
                        <TableCell>
                          <span className="block text-sm">{l.actorEmail ?? "—"}</span>
                          <span className="text-xs text-muted-foreground">{ROLE_LABELS[l.actorRole ?? ""] ?? ""}</span>
                        </TableCell>
                        <TableCell>
                          <span className="block text-sm">{l.summary}</span>
                          <Badge variant="secondary" className="mt-1">{AUDIT_CATEGORY_LABELS[l.category]}</Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <Pagination pagination={paginaLog} noun={["acción", "acciones"]} />
              </div>
            )}
          </CardContent>
        </Card>
      </section>
    </>
  );
}

export default function AuditoriaPage() {
  return (
    <RequireRole roles={["ADMIN"]}>
      <Auditoria />
    </RequireRole>
  );
}

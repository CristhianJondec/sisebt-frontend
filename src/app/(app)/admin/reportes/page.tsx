"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  BarChart3,
  BriefcaseBusiness,
  Clock,
  FileSpreadsheet,
  FileText,
  FileType,
  GraduationCap,
  Smile,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { BarList, StatCard } from "@/components/dashboard/charts";
import { PageHeader } from "@/components/layout/page-header";
import { RequireRole } from "@/components/require-role";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FigureInsight } from "@/components/insight/figure-insight";
import { leerDistribucion } from "@/lib/insight";
import { exportarReporteWord } from "@/lib/export-word";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { exportarEgresadosExcel } from "@/lib/export-excel";
import {
  EMPLOYMENT_STATUS_LABELS,
  type EmploymentStatus,
  SALARY_RANGE_LABELS,
  type SalaryRange,
  apiErrorMessage,
  fetchGraduates,
} from "@/lib/graduates";
import { APPLICATION_STATUS_LABELS, type ApplicationStatus } from "@/lib/jobs";
import {
  type ReportFilters,
  describirFiltros,
  fetchReportSummary,
  filtrosAQuery,
  reportQueryKey,
} from "@/lib/reports";

function Reportes() {
  const [filtros, setFiltros] = useState<ReportFilters>({});
  const [exportando, setExportando] = useState(false);
  const consulta = useQuery({
    queryKey: reportQueryKey(filtros),
    queryFn: () => fetchReportSummary(filtros),
    placeholderData: keepPreviousData,
  });

  async function exportarExcel() {
    setExportando(true);
    try {
      // El detalle por egresado se filtra igual que los indicadores del backend.
      const todos = await fetchGraduates(filtros.cohort ? { cohort: filtros.cohort } : {});
      const filtrados = todos.filter((g) => {
        const egreso = g.graduationDate.slice(0, 10);
        return (
          (!filtros.program || g.program === filtros.program) &&
          (!filtros.from || egreso >= filtros.from) &&
          (!filtros.to || egreso <= filtros.to)
        );
      });
      await exportarEgresadosExcel(filtrados, describirFiltros(filtros));
      toast.success("Excel descargado");
    } catch {
      toast.error("No se pudo generar el Excel");
    } finally {
      setExportando(false);
    }
  }

  if (consulta.isPending) return <LoadingState />;
  if (consulta.isError) return <ErrorState>{apiErrorMessage(consulta.error)}</ErrorState>;

  const r = consulta.data;
  const set = (campo: keyof ReportFilters, valor: string | number | undefined) =>
    setFiltros((f) => ({ ...f, [campo]: valor || undefined }));
  const conEmpleo = r.employment.EMPLOYED + r.employment.INDEPENDENT;
  const totalPostulaciones = Object.values(r.jobBoard.applications).reduce((a, b) => a + b, 0);
  const filtroTexto = describirFiltros(filtros) ?? "sin filtros";
  const itemsEmpleo = (Object.keys(EMPLOYMENT_STATUS_LABELS) as EmploymentStatus[]).map((e) => ({
    label: EMPLOYMENT_STATUS_LABELS[e],
    value: r.employment[e],
  }));
  const itemsSalario = (Object.keys(SALARY_RANGE_LABELS) as SalaryRange[]).map((k) => ({
    label: SALARY_RANGE_LABELS[k],
    value: r.salaryRanges.find((x) => x.label === k)?.value ?? 0,
  }));
  const itemsPostulaciones = (Object.keys(APPLICATION_STATUS_LABELS) as ApplicationStatus[]).map((e) => ({
    label: APPLICATION_STATUS_LABELS[e],
    value: r.jobBoard.applications[e],
  }));
  const itemsEncuestas = r.surveys.map((x) => ({ label: x.title, value: x.responses, percentage: x.responseRate }));
  const kpis = [
    { label: "Egresados", value: r.totalGraduates },
    { label: "Empleabilidad (%)", value: r.employabilityRate },
    { label: "Inserción promedio (meses)", value: r.avgInsertionMonths ?? "sin datos" },
    { label: "Satisfacción (1-5)", value: r.avgSatisfaction ?? "sin datos" },
    { label: "Respuestas de satisfacción", value: r.satisfactionAnswers },
  ];

  const figuras = {
    kpis: {
      title: "Indicadores principales",
      description: `Filtros: ${filtroTexto}`,
      method:
        "Egresados: perfiles registrados que cumplen los filtros. Empleabilidad = (empleados + independientes) / egresados × 100, según la experiencia marcada como actual. Inserción = meses promedio entre la fecha de egreso y el inicio del primer empleo posterior. Satisfacción = promedio de la pregunta de satisfacción (escala 1-5) de todas las encuestas.",
      data: { filtros: filtroTexto, indicadores: kpis },
      reading: [
        `De ${r.totalGraduates} egresados, ${conEmpleo} tienen empleo o trabajan de forma independiente: empleabilidad de ${r.employabilityRate}%.`,
        r.avgInsertionMonths !== null
          ? `En promedio consiguen su primer empleo ${r.avgInsertionMonths.toFixed(1)} meses después de egresar${r.avgInsertionMonths <= 6 ? ", una inserción rápida" : r.avgInsertionMonths > 12 ? ", una inserción lenta que conviene atender" : ""}.`
          : "Aún no hay experiencias suficientes para estimar el tiempo de inserción.",
        r.avgSatisfaction !== null
          ? `La satisfacción con la formación es ${r.avgSatisfaction.toFixed(2)} de 5 (${r.satisfactionAnswers} respuestas)${r.avgSatisfaction >= 4 ? ": valoración alta" : r.avgSatisfaction < 3 ? ": valoración baja, prioritaria" : ": valoración intermedia"}.`
          : "Todavía no hay respuestas de satisfacción.",
      ],
    },
    empleo: {
      title: "Tasa de empleabilidad",
      description: `Situación laboral actual · ${filtroTexto}`,
      method:
        "Cada egresado se clasifica por su experiencia marcada como «actual»: si es por cuenta propia cuenta como independiente; si es en relación de dependencia, como empleado; sin experiencia actual, como desempleado. Los datos los declara el propio egresado en su perfil.",
      data: { items: itemsEmpleo, filtros: filtroTexto },
    },
    sectores: {
      title: "Sectores de inserción",
      description: `Sector del empleo actual · ${filtroTexto}`,
      method: "Se agrupa el campo «sector» de la experiencia actual de cada egresado con trabajo. El sector lo escribe el egresado (o se detecta del CV).",
      data: { items: r.sectors, filtros: filtroTexto },
    },
    salarios: {
      title: "Rangos salariales",
      description: `Según el empleo actual declarado · ${filtroTexto}`,
      method: "Rango salarial mensual (soles) de la experiencia actual. Es un campo opcional: solo cuentan quienes decidieron indicarlo, por eso el total puede ser menor que el de egresados con empleo.",
      data: { items: itemsSalario, filtros: filtroTexto },
    },
    encuestas: {
      title: "Tasa de respuesta por encuesta",
      description: "Respuestas sobre egresados del público objetivo",
      method: "Tasa = respuestas recibidas / egresados elegibles × 100. Elegibles son todos los egresados o los de la promoción a la que se dirigió la encuesta.",
      data: { items: itemsEncuestas, detalle: r.surveys },
      reading: r.surveys.length
        ? [
            `Se publicaron ${r.surveys.length} encuesta(s); la tasa promedio de respuesta es ${Math.round(r.surveys.reduce((a, x) => a + x.responseRate, 0) / r.surveys.length)}%.`,
            ...r.surveys.filter((x) => x.responseRate < 30).map((x) => `«${x.title}» tiene baja participación (${x.responseRate}%): conviene enviar un recordatorio.`),
          ]
        : ["No hay encuestas publicadas."],
    },
    bolsa: {
      title: "Bolsa de trabajo",
      description: `${r.jobBoard.openOffers} ofertas vigentes de ${r.jobBoard.offers} · ${r.jobBoard.companies.APPROVED} empresas aprobadas`,
      method: "Conteo de postulaciones por estado (recibida, en revisión, aceptada, rechazada) de todas las ofertas publicadas por empresas aprobadas.",
      data: { items: itemsPostulaciones, ofertas: r.jobBoard.offers, vigentes: r.jobBoard.openOffers, empresas: r.jobBoard.companies },
    },
  };

  function exportarWord() {
    const lectura = (f: { reading?: string[]; data: Record<string, unknown> }) =>
      f.reading ?? leerDistribucion((f.data.items as { label: string; value: number }[]) ?? []);
    exportarReporteWord({
      titulo: "Reporte de empleabilidad de egresados",
      subtitulo: `Filtros: ${filtroTexto}`,
      secciones: [
        { titulo: figuras.kpis.title, tabla: { columnas: ["Indicador", "Valor"], filas: kpis.map((k) => [k.label, String(k.value)]) }, lectura: lectura(figuras.kpis), metodo: figuras.kpis.method },
        ...[figuras.empleo, figuras.sectores, figuras.salarios, figuras.bolsa].map((f) => {
          const items = f.data.items as { label: string; value: number }[];
          const total = items.reduce((a, b) => a + b.value, 0);
          return {
            titulo: f.title,
            tabla: { columnas: ["Categoría", "Cantidad", "%"], filas: items.map((i) => [i.label, String(i.value), `${total ? Math.round((i.value / total) * 100) : 0}%`]) },
            lectura: lectura(f),
            metodo: f.method,
          };
        }),
        {
          titulo: figuras.encuestas.title,
          tabla: { columnas: ["Encuesta", "Respuestas", "Elegibles", "Tasa"], filas: r.surveys.map((x) => [x.title, String(x.responses), String(x.eligible), `${x.responseRate}%`]) },
          lectura: figuras.encuestas.reading,
          metodo: figuras.encuestas.method,
        },
      ],
    });
    toast.success("Documento Word descargado");
  }

  return (
    <>
      <PageHeader
        title="Reportes"
        description="Indicadores de empleabilidad para informes de gestión y acreditación."
        actions={
          <>
            <Button variant="outline" disabled={r.totalGraduates === 0 || exportando} onClick={() => void exportarExcel()}>
              <FileSpreadsheet aria-hidden />
              {exportando ? "Generando..." : "Excel"}
            </Button>
            <Button variant="outline" disabled={r.totalGraduates === 0} onClick={exportarWord}>
              <FileType aria-hidden />
              Word
            </Button>
            <Link href={`/resumen-ejecutivo?${filtrosAQuery(filtros)}`} className={buttonVariants({ variant: "outline" })}>
              <FileText aria-hidden />
              PDF
            </Link>
          </>
        }
      />

      <Card>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="f-promocion">Promoción</Label>
            <NativeSelect id="f-promocion" className="w-full" value={filtros.cohort ?? ""}
              onChange={(e) => set("cohort", Number(e.target.value))}>
              <NativeSelectOption value="">Todas</NativeSelectOption>
              {r.filterOptions.cohorts.map((p) => <NativeSelectOption key={p} value={p}>{p}</NativeSelectOption>)}
            </NativeSelect>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="f-programa">Programa</Label>
            <NativeSelect id="f-programa" className="w-full" value={filtros.program ?? ""}
              onChange={(e) => set("program", e.target.value)}>
              <NativeSelectOption value="">Todos</NativeSelectOption>
              {r.filterOptions.programs.map((p) => <NativeSelectOption key={p} value={p}>{p}</NativeSelectOption>)}
            </NativeSelect>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="f-desde">Egreso desde</Label>
            <Input id="f-desde" type="date" value={filtros.from ?? ""} onChange={(e) => set("from", e.target.value)} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="f-hasta">Egreso hasta</Label>
            <Input id="f-hasta" type="date" min={filtros.from} value={filtros.to ?? ""} onChange={(e) => set("to", e.target.value)} />
          </div>
        </CardContent>
      </Card>

      {r.totalGraduates === 0 ? (
        <EmptyState icon={BarChart3} title="Sin datos para estos filtros"
          description="Ajusta la promoción, el programa o el rango de fechas." />
      ) : (
        <>
          <div className="-mb-2 flex items-center justify-between">
            <h2 className="text-sm font-medium text-muted-foreground">Indicadores principales</h2>
            <FigureInsight spec={figuras.kpis} />
          </div>
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Egresados" icon={GraduationCap} value={r.totalGraduates} hint="Con los filtros aplicados" />
            <StatCard label="Empleabilidad" icon={TrendingUp} value={`${r.employabilityRate}%`}
              hint={`${conEmpleo} con empleo o independientes`} />
            <StatCard label="Inserción promedio" icon={Clock}
              value={r.avgInsertionMonths !== null ? `${r.avgInsertionMonths.toFixed(1)} m` : "—"}
              hint="Meses hasta el primer empleo" />
            <StatCard label="Satisfacción" icon={Smile}
              value={r.avgSatisfaction !== null ? r.avgSatisfaction.toFixed(2) : "—"}
              hint={`Promedio 1-5 · ${r.satisfactionAnswers} respuestas`} />
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Tasa de empleabilidad</CardTitle>
                <CardAction><FigureInsight spec={figuras.empleo} /></CardAction>
                <CardDescription>Situación laboral actual</CardDescription>
              </CardHeader>
              <CardContent>
                <BarList items={itemsEmpleo} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Sectores de inserción</CardTitle>
                <CardAction><FigureInsight spec={figuras.sectores} /></CardAction>
                <CardDescription>Sector del empleo actual de los egresados con trabajo</CardDescription>
              </CardHeader>
              <CardContent>
                {r.sectors.length ? (
                  <BarList items={r.sectors} />
                ) : (
                  <p className="py-8 text-center text-sm text-muted-foreground">Sin experiencias registradas.</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Rangos salariales</CardTitle>
                <CardAction><FigureInsight spec={figuras.salarios} /></CardAction>
                <CardDescription>Según el empleo actual declarado (opcional para el egresado)</CardDescription>
              </CardHeader>
              <CardContent>
                {r.salaryRanges.length ? (
                  <BarList
                    items={(Object.keys(SALARY_RANGE_LABELS) as SalaryRange[]).map((k) => ({
                      label: SALARY_RANGE_LABELS[k],
                      value: r.salaryRanges.find((s) => s.label === k)?.value ?? 0,
                    }))}
                  />
                ) : (
                  <p className="py-8 text-center text-sm text-muted-foreground">Ningún egresado indicó su rango salarial.</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Tasa de respuesta por encuesta</CardTitle>
                <CardAction><FigureInsight spec={figuras.encuestas} /></CardAction>
                <CardDescription>Respuestas sobre egresados del público objetivo</CardDescription>
              </CardHeader>
              <CardContent>
                {r.surveys.length ? (
                  <ul className="flex flex-col gap-3">
                    {r.surveys.map((s) => (
                      <li key={s.id} className="flex flex-col gap-1.5">
                        <div className="flex justify-between gap-3 text-sm">
                          <span className="truncate font-medium">{s.title}</span>
                          <span className="shrink-0 tabular-nums text-muted-foreground">
                            {s.responses}/{s.eligible} · {s.responseRate}%
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-muted">
                          <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, s.responseRate)}%` }} />
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="py-8 text-center text-sm text-muted-foreground">No hay encuestas publicadas.</p>
                )}
              </CardContent>
            </Card>
          </section>
        </>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BriefcaseBusiness aria-hidden className="size-4 text-primary" />
            Bolsa de trabajo
          </CardTitle>
          <CardDescription>
            {r.jobBoard.openOffers} ofertas vigentes de {r.jobBoard.offers} publicadas ·{" "}
            {r.jobBoard.companies.APPROVED} empresas aprobadas · {totalPostulaciones} postulaciones
          </CardDescription>
          <CardAction><FigureInsight spec={figuras.bolsa} /></CardAction>
        </CardHeader>
        <CardContent>
          <BarList
            className="lg:grid lg:grid-cols-2 lg:gap-x-10"
            items={(Object.keys(APPLICATION_STATUS_LABELS) as ApplicationStatus[]).map((e) => ({
              label: APPLICATION_STATUS_LABELS[e],
              value: r.jobBoard.applications[e],
            }))}
          />
        </CardContent>
      </Card>
    </>
  );
}

export default function ReportesPage() {
  return (
    <RequireRole roles={["ADMIN"]}>
      <Reportes />
    </RequireRole>
  );
}

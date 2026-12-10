"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BriefcaseBusiness, CircleCheck, FileUser, Search } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { toast } from "sonner";
import { StatCard } from "@/components/dashboard/charts";
import { OffersTable } from "@/components/jobs/offers-table";
import { PageHeader } from "@/components/layout/page-header";
import { RequireRole } from "@/components/require-role";
import { ErrorState, LoadingState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { confirmar } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { apiErrorMessage } from "@/lib/graduates";
import { AREAS, MODALITY_LABELS, type Offer, QK, fetchOffers, setOfferStatus } from "@/lib/jobs";

function OfertasAdmin() {
  const queryClient = useQueryClient();
  const [busqueda, setBusqueda] = useState("");
  const [area, setArea] = useState("");
  const [modalidad, setModalidad] = useState("");
  const [estado, setEstado] = useState<"" | "abierta" | "vencida" | "cerrada">("");
  const termino = useDeferredValue(busqueda).trim().toLowerCase();
  const consulta = useQuery({ queryKey: [...QK.offers, "admin"], queryFn: () => fetchOffers() });

  const alternar = useMutation({
    mutationFn: (o: Offer) => setOfferStatus(o.id, o.status === "OPEN" ? "CLOSED" : "OPEN"),
    onSuccess: (o) => {
      toast.success(o.status === "OPEN" ? `${o.title} reabierta` : `${o.title} cerrada`);
      void queryClient.invalidateQueries({ queryKey: QK.offers });
    },
    onError: (error) => toast.error(apiErrorMessage(error)),
  });

  async function alternarOferta(o: Offer) {
    const ok = o.status !== "OPEN" || await confirmar({
      title: "Cerrar oferta",
      description: `«${o.title}» de ${o.company.name} dejará de recibir postulaciones. Podrás reabrirla después.`,
      confirmLabel: "Cerrar oferta",
    });
    if (ok) alternar.mutate(o);
  }

  if (consulta.isPending) return <LoadingState />;
  if (consulta.isError) return <ErrorState>{apiErrorMessage(consulta.error)}</ErrorState>;

  const todas = consulta.data;
  const ofertas = todas.filter(
    (o) =>
      (!area || o.area === area) &&
      (!modalidad || o.modality === modalidad) &&
      (!estado ||
        (estado === "abierta" && o.acceptingApplications) ||
        (estado === "vencida" && o.status === "OPEN" && !o.acceptingApplications) ||
        (estado === "cerrada" && o.status !== "OPEN")) &&
      `${o.title} ${o.company.name}`.toLowerCase().includes(termino),
  );
  const hayFiltros = Boolean(busqueda || area || modalidad || estado);

  return (
    <>
      <section className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Ofertas publicadas" icon={BriefcaseBusiness} value={todas.length} />
        <StatCard label="Vigentes" icon={CircleCheck} value={todas.filter((o) => o.acceptingApplications).length} />
        <StatCard label="Postulaciones" icon={FileUser} value={todas.reduce((s, o) => s + o.applicationCount, 0)} />
      </section>

      <Card className="gap-0 py-0">
        <div className="flex flex-col gap-2 border-b p-4 sm:flex-row">
          <div className="relative flex-1">
            <Search aria-hidden className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input aria-label="Buscar oferta" type="search" placeholder="Buscar por puesto o empresa" className="pl-9"
              value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
          </div>
          <NativeSelect aria-label="Área" value={area} onChange={(e) => setArea(e.target.value)}>
            <NativeSelectOption value="">Todas las áreas</NativeSelectOption>
            {AREAS.map((a) => <NativeSelectOption key={a} value={a}>{a}</NativeSelectOption>)}
          </NativeSelect>
          <NativeSelect aria-label="Modalidad" value={modalidad} onChange={(e) => setModalidad(e.target.value)}>
            <NativeSelectOption value="">Todas las modalidades</NativeSelectOption>
            {Object.entries(MODALITY_LABELS).map(([v, l]) => <NativeSelectOption key={v} value={v}>{l}</NativeSelectOption>)}
          </NativeSelect>
          <NativeSelect aria-label="Estado" value={estado} onChange={(e) => setEstado(e.target.value as typeof estado)}>
            <NativeSelectOption value="">Todos los estados</NativeSelectOption>
            <NativeSelectOption value="abierta">Abiertas</NativeSelectOption>
            <NativeSelectOption value="vencida">Vencidas</NativeSelectOption>
            <NativeSelectOption value="cerrada">Cerradas</NativeSelectOption>
          </NativeSelect>
          {hayFiltros && (
            <Button variant="ghost" onClick={() => { setBusqueda(""); setArea(""); setModalidad(""); setEstado(""); }}>
              Limpiar
            </Button>
          )}
        </div>
        <OffersTable offers={ofertas} onToggle={(o) => void alternarOferta(o)} />
      </Card>
    </>
  );
}

export default function OfertasAdminPage() {
  return (
    <RequireRole roles={["ADMIN"]}>
      <PageHeader
        title="Ofertas laborales"
        description="Supervisa las ofertas publicadas por las empresas aprobadas."
      />
      <OfertasAdmin />
    </RequireRole>
  );
}

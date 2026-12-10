"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Check, Clock, Search, X } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { toast } from "sonner";
import { StatCard } from "@/components/dashboard/charts";
import { PageHeader } from "@/components/layout/page-header";
import { RequireRole } from "@/components/require-role";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { CompanyStatusBadge } from "@/components/status-badges";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { confirmar } from "@/components/ui/confirm-dialog";
import { Pagination } from "@/components/ui/pagination";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { apiErrorMessage } from "@/lib/graduates";
import { usePagination } from "@/lib/use-pagination";
import { cn } from "@/lib/utils";
import { COMPANY_STATUS_LABELS, type Company, type CompanyStatus, QK, fetchCompanies, formatShortDate, initials, setCompanyStatus } from "@/lib/jobs";

function Empresas() {
  const queryClient = useQueryClient();
  const [busqueda, setBusqueda] = useState("");
  const [estado, setEstado] = useState<CompanyStatus | null>(null);
  const termino = useDeferredValue(busqueda).trim().toLowerCase();
  const consulta = useQuery({ queryKey: QK.companies, queryFn: fetchCompanies });

  const resolver = useMutation({
    mutationFn: ({ c, aprobar }: { c: Company; aprobar: boolean }) =>
      setCompanyStatus(c.id, aprobar ? "APPROVED" : "REJECTED"),
    onSuccess: (c) => {
      toast.success(c.status === "APPROVED" ? `${c.name} fue aprobada` : `${c.name} fue rechazada`);
      void queryClient.invalidateQueries({ queryKey: QK.companies });
    },
    onError: (error) => toast.error(apiErrorMessage(error)),
  });

  const todas = consulta.data ?? [];
  // Las pendientes primero: son las que requieren acción del administrador.
  const empresas = todas
    .filter((c) => (!estado || c.status === estado) && `${c.name} ${c.email} ${c.contactEmail}`.toLowerCase().includes(termino))
    .sort((a, b) => Number(b.status === "PENDING") - Number(a.status === "PENDING"));
  const pagina = usePagination(empresas, `${termino}|${estado}`);

  async function rechazar(c: Company) {
    const ok = await confirmar({
      title: "Rechazar empresa",
      description: `${c.name} no podrá publicar ofertas mientras esté rechazada. Podrás aprobarla más adelante.`,
      confirmLabel: "Rechazar",
      destructive: true,
    });
    if (ok) resolver.mutate({ c, aprobar: false });
  }

  if (consulta.isPending) return <LoadingState />;
  if (consulta.isError) return <ErrorState>{apiErrorMessage(consulta.error)}</ErrorState>;

  return (
    <>
      <section className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Registradas" icon={Building2} value={todas.length} />
        <StatCard label="Aprobadas" icon={Check} value={todas.filter((c) => c.status === "APPROVED").length} />
        <StatCard label="Pendientes" icon={Clock} value={todas.filter((c) => c.status === "PENDING").length}
          hint="Requieren validación" />
      </section>

      <Card className="gap-0 py-0">
        <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full max-w-sm">
            <Search aria-hidden className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input type="search" aria-label="Buscar empresa" placeholder="Buscar por nombre o correo" className="pl-9"
              value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
          </div>
          <div role="group" aria-label="Filtrar por estado" className="flex gap-1 overflow-x-auto">
            {([null, "PENDING", "APPROVED", "REJECTED"] as (CompanyStatus | null)[]).map((e) => (
              <button key={e ?? "ALL"} type="button" aria-pressed={estado === e} onClick={() => setEstado(e)}
                className={cn(
                  "flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground",
                  estado === e && "bg-muted text-foreground",
                )}>
                {e ? `${COMPANY_STATUS_LABELS[e]}s` : "Todas"}
                <span className="rounded-full bg-background px-1.5 text-xs tabular-nums ring-1 ring-border">
                  {e ? todas.filter((c) => c.status === e).length : todas.length}
                </span>
              </button>
            ))}
          </div>
        </div>
        {empresas.length === 0 ? (
          <EmptyState icon={Building2} title="No hay empresas que coincidan"
            description="Prueba con otro nombre o cambia el filtro de estado." className="m-4" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Empresa</TableHead>
                <TableHead>Teléfono</TableHead>
                <TableHead>Registro</TableHead>
                <TableHead className="text-right">Ofertas</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="w-48 text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pagina.items.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="pl-4">
                    <span className="flex items-center gap-3">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-xs font-semibold text-muted-foreground">
                        {initials(c.name)}
                      </span>
                      <span className="flex flex-col">
                        <span className="font-medium">{c.name}</span>
                        <span className="text-xs text-muted-foreground">{c.contactEmail}</span>
                      </span>
                    </span>
                  </TableCell>
                  <TableCell className="tabular-nums">{c.phone ?? "—"}</TableCell>
                  <TableCell className="tabular-nums">{formatShortDate(c.createdAt)}</TableCell>
                  <TableCell className="text-right tabular-nums">{c.offerCount}</TableCell>
                  <TableCell>
                    <CompanyStatusBadge status={c.status} />
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1.5">
                      {c.status !== "REJECTED" && (
                        <Button size="sm" variant="outline" disabled={resolver.isPending}
                          onClick={() => void rechazar(c)}>
                          <X aria-hidden />
                          Rechazar
                        </Button>
                      )}
                      {c.status !== "APPROVED" && (
                        <Button size="sm" disabled={resolver.isPending} onClick={() => resolver.mutate({ c, aprobar: true })}>
                          <Check aria-hidden />
                          Aprobar
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <Pagination pagination={pagina} noun={["empresa", "empresas"]} />
      </Card>
    </>
  );
}

export default function EmpresasPage() {
  return (
    <RequireRole roles={["ADMIN"]}>
      <PageHeader
        title="Empresas"
        description="Valida las empresas registradas antes de que puedan publicar ofertas."
      />
      <Empresas />
    </RequireRole>
  );
}

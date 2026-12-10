"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FileUser, Mail } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { EmptyState } from "@/components/states";
import { ApplicationBadge } from "@/components/status-badges";
import { confirmar } from "@/components/ui/confirm-dialog";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Pagination } from "@/components/ui/pagination";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { apiErrorMessage } from "@/lib/graduates";
import {
  APPLICATION_STATUS_LABELS,
  type Application,
  type ApplicationStatus,
  QK,
  formatShortDate,
  initials,
  setApplicationStatus,
} from "@/lib/jobs";
import { usePagination } from "@/lib/use-pagination";

/**
 * Postulaciones con cambio de estado: cada cambio notifica al egresado.
 * El admin ve la empresa; la empresa no. El nombre lleva al perfil del
 * egresado: ficha completa (admin) o perfil publico (empresa).
 */
export function ApplicationsTable({
  applications,
  showCompany = true,
  linkProfiles = true,
}: {
  applications: Application[];
  showCompany?: boolean;
  linkProfiles?: boolean;
}) {
  const queryClient = useQueryClient();
  const cambiar = useMutation({
    mutationFn: ({ id, status }: { id: string; status: ApplicationStatus }) => setApplicationStatus(id, status),
    onSuccess: (a) => {
      toast.success(`${a.graduate.firstName} ${a.graduate.lastName}: ${APPLICATION_STATUS_LABELS[a.status]}`);
      void queryClient.invalidateQueries({ queryKey: QK.applications });
      void queryClient.invalidateQueries({ queryKey: ["reports"] });
    },
    onError: (error) => toast.error(apiErrorMessage(error)),
  });

  const pagina = usePagination(applications, `${applications.length}|${applications[0]?.id ?? ""}`);

  async function cambiarEstado(a: Application, status: ApplicationStatus) {
    // Rechazar notifica al egresado y es difícil de "deshacer" de cara a él: se confirma.
    if (status === "REJECTED") {
      const ok = await confirmar({
        title: "Rechazar postulación",
        description: `${a.graduate.firstName} ${a.graduate.lastName} recibirá una notificación de que su postulación a «${a.offer.title}» no continúa.`,
        confirmLabel: "Rechazar",
        destructive: true,
      });
      if (!ok) return;
    }
    cambiar.mutate({ id: a.id, status });
  }

  if (applications.length === 0) {
    return (
      <EmptyState icon={FileUser} title="Todavía no hay postulaciones"
        description="Cuando los egresados postulen aparecerán aquí." className="m-4" />
    );
  }

  return (
    <>
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="pl-4">Postulante</TableHead>
          <TableHead>Oferta</TableHead>
          {showCompany && <TableHead>Empresa</TableHead>}
          <TableHead>Fecha</TableHead>
          <TableHead>Estado</TableHead>
          <TableHead className="w-44">Cambiar estado</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {pagina.items.map((a) => {
          const nombre = `${a.graduate.firstName} ${a.graduate.lastName}`;
          return (
            <TableRow key={a.id}>
              <TableCell className="pl-4">
                <span className="flex items-center gap-3">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                    {initials(nombre)}
                  </span>
                  <span className="flex flex-col">
                    {linkProfiles ? (
                      <Link
                        href={showCompany ? `/admin/egresados/${a.graduate.id}` : `/empresa/postulantes/${a.graduate.id}`}
                        className="font-medium hover:text-primary hover:underline"
                      >
                        {nombre}
                      </Link>
                    ) : (
                      <span className="font-medium">{nombre}</span>
                    )}
                    <a href={`mailto:${a.graduate.email}`} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-primary">
                      <Mail aria-hidden className="size-3" />
                      {a.graduate.email}
                    </a>
                  </span>
                </span>
              </TableCell>
              <TableCell>{a.offer.title}</TableCell>
              {showCompany && <TableCell className="text-muted-foreground">{a.offer.company.name}</TableCell>}
              <TableCell className="tabular-nums">{formatShortDate(a.createdAt)}</TableCell>
              <TableCell>
                <ApplicationBadge status={a.status} />
              </TableCell>
              <TableCell>
                <NativeSelect
                  size="sm"
                  className="w-full"
                  aria-label={`Estado de ${nombre}`}
                  value={a.status}
                  disabled={cambiar.isPending && cambiar.variables?.id === a.id}
                  onChange={(e) => void cambiarEstado(a, e.target.value as ApplicationStatus)}
                >
                  {Object.entries(APPLICATION_STATUS_LABELS).map(([valor, etiqueta]) => (
                    <NativeSelectOption key={valor} value={valor}>{etiqueta}</NativeSelectOption>
                  ))}
                </NativeSelect>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
    <Pagination pagination={pagina} noun={["postulación", "postulaciones"]} />
    </>
  );
}

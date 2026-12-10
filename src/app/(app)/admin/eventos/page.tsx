"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Pencil, Plus, Trash2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/page-header";
import { RequireRole } from "@/components/require-role";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { confirmar } from "@/components/ui/confirm-dialog";
import { Pagination } from "@/components/ui/pagination";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ImageInput, Thumb } from "@/components/ui/image-input";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { apiErrorMessage } from "@/lib/graduates";
import { type AppEvent, QK, createEvent, deleteEvent, fetchEvents, updateEvent } from "@/lib/jobs";
import { usePagination } from "@/lib/use-pagination";
import { cn } from "@/lib/utils";

const TIPOS = ["Feria laboral", "Charla", "Taller", "Conferencia", "Networking"];

/** Fecha ISO -> valor de <input type="datetime-local"> en hora local. */
function aLocal(iso: string): string {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function NuevoEvento({ evento: original, onClose }: { evento?: AppEvent; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState(original?.title ?? "");
  const [type, setType] = useState(original?.type ?? "Feria laboral");
  const [date, setDate] = useState(original ? aLocal(original.date) : "");
  const [place, setPlace] = useState(original?.place ?? "");
  const [seats, setSeats] = useState(String(original?.seats ?? 100));
  const [description, setDescription] = useState(original?.description ?? "");
  const [imageUrl, setImageUrl] = useState<string | null>(original?.imageUrl ?? null);

  const mutacion = useMutation({
    mutationFn: (input: Parameters<typeof createEvent>[0]) =>
      original ? updateEvent(original.id, input) : createEvent(input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: QK.events });
      toast.success(original ? "Evento actualizado" : "Evento creado");
      onClose();
    },
    onError: (error) => toast.error(apiErrorMessage(error)),
  });

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    mutacion.mutate({
      title,
      type,
      // datetime-local no trae zona: se interpreta en la hora local del navegador.
      date: new Date(date).toISOString(),
      place,
      seats: Number(seats),
      description: description.trim() || undefined,
      imageUrl,
    });
  }

  return (
    <Card className="border-primary/25">
      <CardHeader className="border-b">
        <CardTitle>{original ? "Editar evento" : "Nuevo evento"}</CardTitle>
        <CardDescription>Los egresados lo verán en su sección Eventos y podrán inscribirse.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={enviar} className="grid gap-5 sm:grid-cols-2">
          <div className="flex flex-col gap-2 sm:col-span-2">
            <Label htmlFor="title">Título *</Label>
            <Input id="title" required maxLength={150} value={title}
              placeholder="Feria Laboral UNT 2026" onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="type">Tipo *</Label>
            <Input id="type" required maxLength={50} list="tipos-evento" value={type}
              onChange={(e) => setType(e.target.value)} />
            <datalist id="tipos-evento">
              {TIPOS.map((t) => <option key={t} value={t} />)}
            </datalist>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="date">Fecha y hora *</Label>
            <Input id="date" type="datetime-local" required value={date}
              onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="place">Lugar *</Label>
            <Input id="place" required maxLength={150} value={place}
              placeholder="Campus UNT - Auditorio central" onChange={(e) => setPlace(e.target.value)} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="seats">Cupos *</Label>
            <Input id="seats" type="number" required min={1} max={10000} value={seats}
              onChange={(e) => setSeats(e.target.value)} />
          </div>
          <div className="flex flex-col gap-2 sm:col-span-2">
            <Label>Imagen del evento</Label>
            <ImageInput value={imageUrl} onChange={setImageUrl} label="Subir imagen" />
          </div>
          <div className="flex flex-col gap-2 sm:col-span-2">
            <Label htmlFor="description">Descripción</Label>
            <Textarea id="description" maxLength={2000} value={description}
              onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={mutacion.isPending}>
              {mutacion.isPending ? "Guardando..." : original ? "Guardar cambios" : "Crear evento"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function ListadoEventos() {
  const queryClient = useQueryClient();
  const [creando, setCreando] = useState(false);
  const [editando, setEditando] = useState<AppEvent | null>(null);
  const consulta = useQuery({ queryKey: QK.events, queryFn: fetchEvents });
  const [vista, setVista] = useState<"proximos" | "realizados" | "todos">("proximos");
  const ahora = new Date();
  const todos = consulta.data ?? [];
  const esPasado = (e: AppEvent) => new Date(e.date) < ahora;
  const VISTAS = [
    { valor: "proximos", etiqueta: "Próximos", lista: todos.filter((e) => !esPasado(e)).sort((a, b) => a.date.localeCompare(b.date)) },
    { valor: "realizados", etiqueta: "Realizados", lista: todos.filter(esPasado).sort((a, b) => b.date.localeCompare(a.date)) },
    { valor: "todos", etiqueta: "Todos", lista: todos },
  ] as const;
  const visibles = VISTAS.find((v) => v.valor === vista)?.lista ?? todos;
  const pagina = usePagination(visibles, vista);

  const eliminar = useMutation({
    mutationFn: deleteEvent,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: QK.events });
      toast.success("Evento eliminado");
    },
    onError: (error) => toast.error(apiErrorMessage(error)),
  });

  return (
    <>
      <PageHeader
        title="Eventos"
        description="Ferias laborales, charlas y talleres para la comunidad de egresados."
        actions={
          !creando && !editando && (
            <Button onClick={() => setCreando(true)}>
              <Plus aria-hidden />
              Nuevo evento
            </Button>
          )
        }
      />

      {creando && <NuevoEvento onClose={() => setCreando(false)} />}
      {editando && <NuevoEvento key={editando.id} evento={editando} onClose={() => setEditando(null)} />}

      <Card className="gap-0 py-0">
        <div role="group" aria-label="Filtrar eventos" className="flex gap-1 overflow-x-auto border-b p-2">
          {VISTAS.map(({ valor, etiqueta, lista }) => (
            <button key={valor} type="button" aria-pressed={vista === valor} onClick={() => setVista(valor)}
              className={cn(
                "flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground",
                vista === valor && "bg-muted text-foreground",
              )}>
              {etiqueta}
              {consulta.data && (
                <span className="rounded-full bg-background px-1.5 text-xs tabular-nums ring-1 ring-border">{lista.length}</span>
              )}
            </button>
          ))}
        </div>
        {consulta.isError ? (
          <div className="p-4">
            <ErrorState>{apiErrorMessage(consulta.error)}</ErrorState>
          </div>
        ) : consulta.isPending ? (
          <LoadingState className="m-4" />
        ) : visibles.length === 0 ? (
          <EmptyState icon={CalendarDays}
            title={vista === "proximos" ? "No hay eventos próximos" : vista === "realizados" ? "Aún no se realizan eventos" : "No hay eventos registrados"}
            description="Crea un evento para que los egresados puedan inscribirse." className="m-4" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Evento</TableHead>
                <TableHead>Fecha</TableHead>
                <TableHead>Lugar</TableHead>
                <TableHead className="text-right">Inscritos</TableHead>
                <TableHead className="w-24" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {pagina.items.map((e) => {
                const fecha = new Date(e.date);
                const pasado = fecha < new Date();
                return (
                  <TableRow key={e.id}>
                    <TableCell className="pl-4">
                      <div className="flex items-center gap-3">
                        <Thumb src={e.imageUrl} alt={e.title} className="h-10 w-16" />
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{e.title}</span>
                          <Badge variant="secondary">{e.type}</Badge>
                          {pasado && <Badge variant="outline">Realizado</Badge>}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {fecha.toLocaleString("es-PE", { dateStyle: "medium", timeStyle: "short" })}
                    </TableCell>
                    <TableCell className="text-muted-foreground">{e.place}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {e.registeredCount} / {e.seats}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <Button variant="ghost" size="icon" aria-label={`Editar ${e.title}`}
                        onClick={() => { setCreando(false); setEditando(e); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                        <Pencil aria-hidden className="size-4" />
                      </Button>
                      <Button variant="ghost" size="icon" aria-label={`Eliminar ${e.title}`}
                        disabled={eliminar.isPending}
                        onClick={async () => {
                          const ok = await confirmar({
                            title: "Eliminar evento",
                            description: e.registeredCount
                              ? `Se eliminará «${e.title}» y se cancelarán sus ${e.registeredCount} inscripciones.`
                              : `Se eliminará «${e.title}».`,
                            confirmLabel: "Eliminar",
                            destructive: true,
                          });
                          if (ok) eliminar.mutate(e.id);
                        }}>
                        <Trash2 aria-hidden className="size-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
        <Pagination pagination={pagina} noun={["evento", "eventos"]} />
      </Card>
    </>
  );
}

export default function EventosAdminPage() {
  return (
    <RequireRole roles={["ADMIN"]}>
      <ListadoEventos />
    </RequireRole>
  );
}

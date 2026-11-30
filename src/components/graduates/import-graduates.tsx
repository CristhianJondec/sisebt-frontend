"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Download, FileSpreadsheet, KeyRound, Loader2, TriangleAlert, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { apiClient } from "@/lib/api-client";
import {
  EXCEL_ACCEPT,
  type FilaImportacion,
  descargarCredenciales,
  descargarPlantillaEgresados,
  leerExcelEgresados,
} from "@/lib/excel-import";
import { apiErrorMessage } from "@/lib/graduates";

interface ImportResult {
  created: number;
  updated: number;
  skipped: { row: number; email: string; reason: string }[];
  credentials: { email: string; name: string; temporaryPassword: string }[];
}

async function importar(rows: Record<string, string>[]): Promise<ImportResult> {
  const { data } = await apiClient.post<ImportResult>("/graduates/import", { rows }, { timeout: 180_000 });
  return data;
}

/** Botón + modal: plantilla, vista previa con errores por fila e importación. */
export function ImportGraduates() {
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [abierto, setAbierto] = useState(false);
  const [filas, setFilas] = useState<FilaImportacion[] | null>(null);
  const [archivo, setArchivo] = useState("");
  const [resultado, setResultado] = useState<ImportResult | null>(null);

  const subir = useMutation({
    mutationFn: importar,
    onSuccess: (r) => {
      setResultado(r);
      void queryClient.invalidateQueries({ queryKey: ["graduates"] });
      toast.success(`Importación terminada: ${r.created} cuentas nuevas`);
    },
    onError: (e) => toast.error(apiErrorMessage(e)),
  });

  async function leer(file: File | undefined) {
    if (!file) return;
    try {
      const { filas: f } = await leerExcelEgresados(file);
      setFilas(f);
      setArchivo(file.name);
      setResultado(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo leer el archivo");
    }
  }

  const validas = filas?.filter((f) => f.errores.length === 0) ?? [];
  const conError = filas?.filter((f) => f.errores.length > 0) ?? [];
  const cerrar = () => { if (!subir.isPending) { setAbierto(false); setFilas(null); setResultado(null); } };

  return (
    <>
      <Button variant="outline" onClick={() => setAbierto(true)}>
        <Upload aria-hidden />
        Importar Excel
      </Button>
      <Modal wide open={abierto} onClose={cerrar} title="Importar egresados desde Excel"
        description="Registra a varios egresados a la vez. Luego cada uno entra y mantiene sus datos actualizados."
        footer={
          resultado ? (
            <Button onClick={cerrar}>Listo</Button>
          ) : (
            <>
              <Button variant="outline" onClick={cerrar} disabled={subir.isPending}>Cancelar</Button>
              <Button disabled={!validas.length || subir.isPending} onClick={() => subir.mutate(validas.map((f) => f.datos))}>
                {subir.isPending ? <Loader2 aria-hidden className="animate-spin" /> : <Upload aria-hidden />}
                {subir.isPending ? "Importando..." : `Importar ${validas.length} egresado(s)`}
              </Button>
            </>
          )
        }>
        <div className="flex flex-col gap-4 text-sm">
          {!resultado && (
            <>
              <ol className="flex flex-col gap-2 text-muted-foreground">
                <li>1. Descarga la plantilla (o usa tu propio Excel con encabezados como Correo, Nombres, Apellidos, DNI, Programa, Fecha de egreso).</li>
                <li>2. Súbela: verás una vista previa y los errores de cada fila antes de importar.</li>
              </ol>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => void descargarPlantillaEgresados()}>
                  <Download aria-hidden />
                  Descargar plantilla
                </Button>
                <input ref={input} type="file" accept={EXCEL_ACCEPT} className="hidden"
                  onChange={(e) => { void leer(e.target.files?.[0]); e.target.value = ""; }} />
                <Button size="sm" onClick={() => input.current?.click()}>
                  <FileSpreadsheet aria-hidden />
                  {filas ? "Elegir otro archivo" : "Subir Excel o CSV"}
                </Button>
              </div>
            </>
          )}

          {filas && !resultado && (
            <div className="flex flex-col gap-3">
              <p>
                <span className="font-medium">{archivo}</span>: {filas.length} fila(s) ·{" "}
                <span className="text-emerald-700 dark:text-emerald-400">{validas.length} listas</span>
                {conError.length > 0 && <> · <span className="text-destructive">{conError.length} con errores (se omitirán)</span></>}
              </p>
              <div className="max-h-72 overflow-auto rounded-lg border">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-muted">
                    <tr><th className="p-2">Fila</th><th className="p-2">Egresado</th><th className="p-2">Correo</th><th className="p-2">DNI</th><th className="p-2">Estado</th></tr>
                  </thead>
                  <tbody>
                    {filas.map((f) => (
                      <tr key={f.fila} className="border-t">
                        <td className="p-2 tabular-nums">{f.fila}</td>
                        <td className="p-2">{f.datos.lastName}, {f.datos.firstName}</td>
                        <td className="p-2">{f.datos.email}</td>
                        <td className="p-2 tabular-nums">{f.datos.dni}</td>
                        <td className="p-2">
                          {f.errores.length
                            ? <span className="text-destructive">{f.errores.join(", ")}</span>
                            : <span className="text-emerald-700 dark:text-emerald-400">OK</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {resultado && (
            <div className="flex flex-col gap-3">
              <p className="flex items-center gap-2 font-medium">
                <CheckCircle2 aria-hidden className="size-4 text-emerald-600" />
                {resultado.created} cuenta(s) nuevas · {resultado.updated} perfil(es) creados en cuentas existentes · {resultado.skipped.length} omitidas
              </p>
              {resultado.credentials.length > 0 && (
                <div className="flex flex-col gap-2 rounded-lg border border-amber-500/40 bg-amber-500/5 p-3">
                  <p className="flex items-center gap-2"><KeyRound aria-hidden className="size-4" />
                    Descarga las contraseñas temporales ahora: no se volverán a mostrar.</p>
                  <Button size="sm" className="self-start" onClick={() => void descargarCredenciales(resultado.credentials)}>
                    <Download aria-hidden />
                    Descargar credenciales (Excel)
                  </Button>
                </div>
              )}
              {resultado.skipped.length > 0 && (
                <div className="max-h-48 overflow-auto rounded-lg border p-3 text-xs">
                  <p className="mb-2 flex items-center gap-2 font-medium"><TriangleAlert aria-hidden className="size-4 text-amber-600" />Filas omitidas</p>
                  <ul className="flex flex-col gap-1">
                    {resultado.skipped.map((s) => <li key={`${s.row}-${s.email}`}>Fila {s.row} ({s.email || "sin correo"}): {s.reason}</li>)}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}

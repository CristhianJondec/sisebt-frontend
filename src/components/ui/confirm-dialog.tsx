"use client";

import { TriangleAlert } from "lucide-react";
import { create } from "zustand";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";

export interface ConfirmOptions {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Acciones irreversibles o que quitan acceso: botón en rojo. */
  destructive?: boolean;
}

interface ConfirmState {
  request: (ConfirmOptions & { resolve: (ok: boolean) => void }) | null;
}

const useConfirmStore = create<ConfirmState>(() => ({ request: null }));

/**
 * Reemplazo de `window.confirm` con el estilo de la aplicación.
 * Resuelve `true` si se confirma; `false` si se cancela o se cierra.
 */
export function confirmar(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    // Si había otra confirmación abierta, se da por cancelada.
    useConfirmStore.getState().request?.resolve(false);
    useConfirmStore.setState({ request: { ...options, resolve } });
  });
}

function responder(ok: boolean) {
  const { request } = useConfirmStore.getState();
  useConfirmStore.setState({ request: null });
  request?.resolve(ok);
}

const cancelar = () => responder(false);

/** Se monta una sola vez (layout raíz) para atender las llamadas a `confirmar`. */
export function ConfirmDialogHost() {
  const request = useConfirmStore((s) => s.request);

  return (
    <Modal
      open={request !== null}
      onClose={cancelar}
      title={request?.title ?? ""}
      footer={
        <>
          <Button variant="outline" onClick={cancelar}>{request?.cancelLabel ?? "Cancelar"}</Button>
          <Button
            autoFocus
            variant={request?.destructive ? "destructive" : "default"}
            className={request?.destructive ? "bg-destructive text-white hover:bg-destructive/90 dark:bg-destructive dark:hover:bg-destructive/90" : undefined}
            onClick={() => responder(true)}
          >
            {request?.confirmLabel ?? "Confirmar"}
          </Button>
        </>
      }
    >
      <div className="flex gap-3 text-sm">
        {request?.destructive && (
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <TriangleAlert aria-hidden className="size-4" />
          </span>
        )}
        <p className="self-center text-muted-foreground">{request?.description ?? "¿Deseas continuar?"}</p>
      </div>
    </Modal>
  );
}

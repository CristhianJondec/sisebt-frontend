import { Loader2 } from "lucide-react";

/** Cursor parpadeante al final del texto que la IA está escribiendo. */
export function Caret() {
  return <span aria-hidden className="ml-0.5 inline-block h-[1em] w-0.5 translate-y-0.5 animate-pulse bg-primary" />;
}

/** Línea de estado mientras la respuesta llega por streaming. */
export function Generando({ texto = "Generando con IA..." }: { texto?: string }) {
  return (
    <p className="flex items-center gap-2 text-xs text-muted-foreground" role="status">
      <Loader2 aria-hidden className="size-3.5 animate-spin text-primary" />
      {texto}
    </p>
  );
}

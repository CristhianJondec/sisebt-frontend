"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { PAGE_SIZES, type Pagination as PaginationState, pageWindow } from "@/lib/use-pagination";
import { cn } from "@/lib/utils";

interface PaginationProps<T> {
  pagination: PaginationState<T>;
  /** Sustantivo en singular y plural: ["usuario", "usuarios"]. */
  noun: [string, string];
  className?: string;
}

/** Pie de tabla: rango visible, tamaño de página y navegación entre páginas. */
export function Pagination<T>({ pagination: p, noun, className }: PaginationProps<T>) {
  const ref = useRef<HTMLElement>(null);
  if (p.total === 0) return null;

  /** Cambia de página y, si el inicio del listado quedó arriba, vuelve a él. */
  function ir(page: number) {
    p.setPage(page);
    const contenedor = ref.current?.parentElement;
    if (!contenedor) return;
    const top = contenedor.getBoundingClientRect().top;
    // 72 px: alto de la cabecera fija más un margen.
    if (top < 72) window.scrollTo({ top: window.scrollY + top - 72, behavior: "smooth" });
  }
  const nombre = p.total === 1 ? noun[0] : noun[1];
  const conPaginas = p.total > PAGE_SIZES[0];

  return (
    <nav
      ref={ref}
      aria-label={`Paginación de ${noun[1]}`}
      className={cn(
        "flex flex-col gap-3 border-t px-4 py-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between print:hidden",
        className,
      )}
    >
      <div className="flex items-center gap-3">
        <span aria-live="polite">
          {conPaginas ? (
            <>
              Mostrando <span className="font-medium text-foreground tabular-nums">{p.from}–{p.to}</span> de{" "}
              <span className="font-medium text-foreground tabular-nums">{p.total}</span> {nombre}
            </>
          ) : (
            <>
              <span className="font-medium text-foreground tabular-nums">{p.total}</span> {nombre}
            </>
          )}
        </span>
        {conPaginas && (
          <label className="flex items-center gap-2">
            <span className="hidden sm:inline">Por página</span>
            <NativeSelect size="sm" aria-label="Filas por página" value={p.pageSize}
              onChange={(e) => p.setPageSize(Number(e.target.value))}>
              {PAGE_SIZES.map((n) => <NativeSelectOption key={n} value={n}>{n}</NativeSelectOption>)}
            </NativeSelect>
          </label>
        )}
      </div>

      {p.pageCount > 1 && (
        <div className="flex items-center gap-1">
          <Button size="icon-sm" variant="ghost" aria-label="Página anterior" disabled={p.page === 1}
            onClick={() => ir(p.page - 1)}>
            <ChevronLeft aria-hidden />
          </Button>
          {pageWindow(p.page, p.pageCount).map((n, i) =>
            n === "…" ? (
              <span key={`e${i}`} aria-hidden className="px-1">…</span>
            ) : (
              <Button key={n} size="icon-sm" variant={n === p.page ? "outline" : "ghost"}
                aria-label={`Página ${n}`} aria-current={n === p.page ? "page" : undefined}
                className={cn("tabular-nums", n === p.page && "font-semibold text-foreground")}
                onClick={() => ir(n)}>
                {n}
              </Button>
            ),
          )}
          <Button size="icon-sm" variant="ghost" aria-label="Página siguiente" disabled={p.page === p.pageCount}
            onClick={() => ir(p.page + 1)}>
            <ChevronRight aria-hidden />
          </Button>
        </div>
      )}
    </nav>
  );
}

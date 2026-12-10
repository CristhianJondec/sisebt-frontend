import { useState } from "react";

export const PAGE_SIZES = [10, 25, 50] as const;

export interface Pagination<T> {
  /** Elementos de la página actual. */
  items: T[];
  page: number;
  pageCount: number;
  pageSize: number;
  total: number;
  /** Posición (base 1) del primer y último elemento visibles. */
  from: number;
  to: number;
  setPage: (page: number) => void;
  setPageSize: (size: number) => void;
}

/**
 * Paginación en el cliente para listados que el backend devuelve completos.
 * `resetKey` debe cambiar cuando cambian los filtros: vuelve a la página 1.
 */
export function usePagination<T>(all: readonly T[], resetKey = "", initialPageSize = 10): Pagination<T> {
  const [page, setPageState] = useState(1);
  const [pageSize, setPageSizeState] = useState(initialPageSize);
  const [clave, setClave] = useState(resetKey);

  // Ajuste de estado durante el render: evita un render intermedio con la página vieja.
  if (clave !== resetKey) {
    setClave(resetKey);
    setPageState(1);
  }

  const total = all.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  // Si la lista se achica (p. ej. tras eliminar), no se queda en una página vacía.
  const actual = Math.min(clave !== resetKey ? 1 : page, pageCount);
  const inicio = (actual - 1) * pageSize;

  return {
    items: all.slice(inicio, inicio + pageSize),
    page: actual,
    pageCount,
    pageSize,
    total,
    from: total === 0 ? 0 : inicio + 1,
    to: Math.min(inicio + pageSize, total),
    setPage: (p) => setPageState(Math.min(Math.max(1, p), pageCount)),
    setPageSize: (size) => {
      setPageSizeState(size);
      setPageState(1);
    },
  };
}

/** Números de página a mostrar, con "…" donde se omiten: 1 … 4 5 6 … 12 */
export function pageWindow(page: number, pageCount: number): (number | "…")[] {
  if (pageCount <= 7) return Array.from({ length: pageCount }, (_, i) => i + 1);
  const desde = Math.max(2, Math.min(page - 1, pageCount - 4));
  const hasta = Math.min(pageCount - 1, Math.max(page + 1, 5));
  const medio = Array.from({ length: hasta - desde + 1 }, (_, i) => desde + i);
  return [1, ...(desde > 2 ? ["…" as const] : []), ...medio, ...(hasta < pageCount - 1 ? ["…" as const] : []), pageCount];
}

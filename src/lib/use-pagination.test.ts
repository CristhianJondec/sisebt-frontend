import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { pageWindow, usePagination } from "@/lib/use-pagination";

const numeros = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

describe("usePagination", () => {
  it("divide la lista y calcula el rango visible", () => {
    const { result } = renderHook(() => usePagination(numeros(23)));
    expect(result.current.items).toEqual(numeros(10));
    expect(result.current.pageCount).toBe(3);

    act(() => result.current.setPage(3));
    expect(result.current.items).toEqual([21, 22, 23]);
    expect([result.current.from, result.current.to]).toEqual([21, 23]);
  });

  it("vuelve a la página 1 cuando cambian los filtros", () => {
    const { result, rerender } = renderHook(({ clave }) => usePagination(numeros(30), clave), {
      initialProps: { clave: "a" },
    });
    act(() => result.current.setPage(2));
    expect(result.current.page).toBe(2);

    rerender({ clave: "b" });
    expect(result.current.page).toBe(1);
  });

  it("no se queda en una página vacía si la lista se achica", () => {
    const { result, rerender } = renderHook(({ n }) => usePagination(numeros(n)), { initialProps: { n: 25 } });
    act(() => result.current.setPage(3));
    rerender({ n: 15 });
    expect(result.current.page).toBe(2);
    expect(result.current.items).toEqual([11, 12, 13, 14, 15]);
  });

  it("al cambiar el tamaño de página vuelve al inicio", () => {
    const { result } = renderHook(() => usePagination(numeros(60)));
    act(() => result.current.setPage(4));
    act(() => result.current.setPageSize(25));
    expect(result.current.page).toBe(1);
    expect(result.current.pageCount).toBe(3);
  });
});

describe("pageWindow", () => {
  it("muestra todas las páginas cuando son pocas", () => {
    expect(pageWindow(2, 5)).toEqual([1, 2, 3, 4, 5]);
  });

  it("omite páginas lejanas con puntos suspensivos", () => {
    expect(pageWindow(1, 12)).toEqual([1, 2, 3, 4, 5, "…", 12]);
    expect(pageWindow(6, 12)).toEqual([1, "…", 5, 6, 7, "…", 12]);
    expect(pageWindow(12, 12)).toEqual([1, "…", 8, 9, 10, 11, 12]);
  });
});

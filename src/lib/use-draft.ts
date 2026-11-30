import { useCallback, useEffect, useRef, useState } from "react";

const PREFIJO = "sisebt:borrador:";

/** Borra todos los borradores (al cerrar sesión, para equipos compartidos). */
export function borrarBorradores(): void {
  if (typeof window === "undefined") return;
  for (const k of Object.keys(window.localStorage)) if (k.startsWith(PREFIJO)) window.localStorage.removeItem(k);
}

/**
 * Estado de formulario que se autoguarda en el navegador: si falla el
 * guardado, se recarga la página o se sale por error, lo escrito no se pierde.
 * Devuelve [valor, setValor, limpiar, restaurado].
 */
export function useBorrador<T>(clave: string, inicial: T) {
  const [valor, setValor] = useState<T>(inicial);
  const [restaurado, setRestaurado] = useState(false);
  const listo = useRef(false);
  const base = useRef(JSON.stringify(inicial));
  const llave = PREFIJO + clave;

  useEffect(() => {
    try {
      const guardado = window.localStorage.getItem(llave);
      if (guardado) {
        const previo = JSON.parse(guardado) as Partial<T>;
        // eslint-disable-next-line react-hooks/set-state-in-effect -- solo existe en el cliente
        setValor((v) => (typeof v === "object" && v !== null && !Array.isArray(v) ? { ...v, ...previo } : (previo as T)));
        setRestaurado(true);
      }
    } catch {
      window.localStorage.removeItem(llave);
    }
    listo.current = true;
  }, [llave]);

  useEffect(() => {
    if (!listo.current) return;
    const json = JSON.stringify(valor);
    if (json === base.current) window.localStorage.removeItem(llave);
    else window.localStorage.setItem(llave, json);
  }, [valor, llave]);

  const limpiar = useCallback(() => {
    base.current = JSON.stringify(valor);
    window.localStorage.removeItem(llave);
    setRestaurado(false);
  }, [llave, valor]);

  return [valor, setValor, limpiar, restaurado] as const;
}

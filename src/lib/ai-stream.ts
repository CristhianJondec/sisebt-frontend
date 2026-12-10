import { useMutation } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { API_URL } from "@/lib/api-client";
import { useAuthStore } from "@/lib/auth-store";
import { redirectToLogin } from "@/lib/navigation";

/** Tope de toda la respuesta: un análisis largo no debería pasar de esto. */
const STREAM_TIMEOUT = 120_000;

/** Error de una respuesta de IA en streaming (lo entiende `apiErrorMessage`). */
export class AiStreamError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "AiStreamError";
  }
}

function mensaje(cuerpo: unknown, porDefecto: string): string {
  const m = (cuerpo as { message?: unknown } | null)?.message;
  if (Array.isArray(m)) return m.join(". ");
  return typeof m === "string" && m ? m : porDefecto;
}

/**
 * POST a un endpoint `/stream` del backend (Server-Sent Events). Llama a
 * `onPartial` con cada vista parcial de la respuesta y resuelve con el
 * resultado final (el mismo JSON que devuelve la variante sin streaming).
 */
export async function streamAi<T, P>(
  path: string,
  body: unknown,
  onPartial: (parcial: P) => void,
  signal?: AbortSignal,
): Promise<T> {
  const { token } = useAuthStore.getState();
  const limite = AbortSignal.timeout(STREAM_TIMEOUT);
  const corte = signal ? AbortSignal.any([signal, limite]) : limite;

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body ?? {}),
      signal: corte,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new AiStreamError(
      limite.aborted ? "La IA tardó demasiado en responder" : "No se pudo contactar la API",
      0,
    );
  }

  if (!res.ok) {
    // Mismo criterio que el interceptor de axios: sesión vencida -> login.
    if (res.status === 401) {
      useAuthStore.getState().clearSession();
      redirectToLogin();
    }
    const cuerpo: unknown = await res.json().catch(() => null);
    throw new AiStreamError(mensaje(cuerpo, "No se pudo completar la solicitud"), res.status);
  }
  if (!res.body) throw new AiStreamError("El navegador no admite respuestas en streaming", 0);

  const lector = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  try {
    for (;;) {
      const { value, done } = await lector.read();
      if (done) break;
      buffer += value.replace(/\r\n/g, "\n");

      let fin: number;
      while ((fin = buffer.indexOf("\n\n")) !== -1) {
        const bloque = buffer.slice(0, fin);
        buffer = buffer.slice(fin + 2);

        let evento = "message";
        let datos = "";
        for (const linea of bloque.split("\n")) {
          if (linea.startsWith("event:")) evento = linea.slice(6).trim();
          else if (linea.startsWith("data:")) datos += linea.slice(5).trimStart();
        }
        if (!datos) continue;
        const json: unknown = JSON.parse(datos);

        if (evento === "partial") onPartial(json as P);
        else if (evento === "done") return json as T;
        else if (evento === "error") {
          throw new AiStreamError(
            mensaje(json, "No se pudo completar la respuesta de la IA"),
            (json as { statusCode?: number }).statusCode ?? 502,
          );
        }
      }
    }
  } catch (error) {
    if (error instanceof AiStreamError || signal?.aborted) throw error;
    throw new AiStreamError(
      limite.aborted ? "La IA tardó demasiado en responder" : "Se cortó la conexión con la IA",
      0,
    );
  } finally {
    lector.releaseLock();
  }
  throw new AiStreamError("La respuesta de la IA terminó antes de tiempo", 502);
}

/**
 * `useMutation` + la respuesta parcial que va llegando. Iniciar de nuevo,
 * `reset()` o desmontar el componente cancelan la generación en curso
 * (el backend deja de pedirle texto a Gemini).
 */
export function useAiStream<T, P, V = void>(
  run: (vars: V, onPartial: (parcial: P) => void, signal: AbortSignal) => Promise<T>,
  options?: { onSuccess?: (data: T) => void; onError?: (error: Error) => void },
) {
  const [parcial, setParcial] = useState<P | null>(null);
  const control = useRef<AbortController | null>(null);

  const mutation = useMutation<T, Error, V>({
    mutationFn: (vars) => {
      control.current?.abort();
      const actual = new AbortController();
      control.current = actual;
      setParcial(null);
      return run(vars, (p) => {
        if (!actual.signal.aborted) setParcial(p);
      }, actual.signal);
    },
    onSuccess: (data) => {
      setParcial(null);
      options?.onSuccess?.(data);
    },
    onError: (error) => {
      if (control.current?.signal.aborted) return; // Cancelado a propósito.
      options?.onError?.(error);
    },
  });

  useEffect(() => () => control.current?.abort(), []);

  const { reset: resetMutation } = mutation;
  const reset = useCallback(() => {
    control.current?.abort();
    setParcial(null);
    resetMutation();
  }, [resetMutation]);

  return { ...mutation, reset, parcial };
}

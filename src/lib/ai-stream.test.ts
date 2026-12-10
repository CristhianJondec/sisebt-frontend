import { afterEach, describe, expect, it, vi } from "vitest";
import { AiStreamError, streamAi } from "@/lib/ai-stream";
import { apiErrorMessage } from "@/lib/graduates";

vi.mock("@/lib/navigation", () => ({ redirectToLogin: vi.fn() }));

/** Respuesta SSE cortada en trozos de `tam` caracteres (como llega por red). */
function respuestaSse(texto: string, tam = 5): Response {
  const cuerpo = new ReadableStream<Uint8Array>({
    start(controller) {
      const bytes = new TextEncoder().encode(texto);
      for (let i = 0; i < bytes.length; i += tam) controller.enqueue(bytes.slice(i, i + tam));
      controller.close();
    },
  });
  return new Response(cuerpo, { status: 200, headers: { "Content-Type": "text/event-stream" } });
}

const evento = (nombre: string, datos: unknown) => `event: ${nombre}\ndata: ${JSON.stringify(datos)}\n\n`;

afterEach(() => vi.unstubAllGlobals());

describe("streamAi", () => {
  it("entrega los parciales en orden y resuelve con el evento final", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respuestaSse(
      evento("partial", { a: "ho" }) + evento("partial", { a: "hola ñandú" }) + evento("done", { a: "hola ñandú", b: 1 }),
    )));
    const parciales: unknown[] = [];

    const final = await streamAi("/ai/x/stream", {}, (p) => parciales.push(p));

    expect(parciales).toEqual([{ a: "ho" }, { a: "hola ñandú" }]);
    expect(final).toEqual({ a: "hola ñandú", b: 1 });
  });

  it("convierte el evento error en un AiStreamError legible", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respuestaSse(
      evento("partial", { a: "x" }) + evento("error", { statusCode: 429, message: "Límite de uso" }),
    )));

    const error = await streamAi("/ai/x/stream", {}, () => {}).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(AiStreamError);
    expect((error as AiStreamError).status).toBe(429);
    expect(apiErrorMessage(error)).toBe("Límite de uso");
  });

  it("usa el mensaje del backend cuando falla antes de abrir el stream", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ message: "Oferta no encontrada", statusCode: 404 }), { status: 404 }),
    ));

    await expect(streamAi("/ai/x/stream", {}, () => {})).rejects.toMatchObject({
      message: "Oferta no encontrada",
      status: 404,
    });
  });

  it("falla si el stream termina sin resultado final", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respuestaSse(evento("partial", { a: "x" }))));

    await expect(streamAi("/ai/x/stream", {}, () => {})).rejects.toBeInstanceOf(AiStreamError);
  });
});

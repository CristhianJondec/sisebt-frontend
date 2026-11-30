/**
 * Exportación a Word sin dependencias: Word abre un HTML con los espacios de
 * nombres de Office como documento propio (.doc), con tablas y estilos.
 * Cada sección puede llevar su tabla, la lectura (interpretación) y el
 * método de cálculo (explicabilidad).
 */
export interface SeccionWord {
  titulo: string;
  parrafos?: string[];
  tabla?: { columnas: string[]; filas: (string | number)[][] };
  /** Interpretación: qué significa. */
  lectura?: string[];
  /** Explicabilidad: cómo se calcula. */
  metodo?: string;
}

export interface DocumentoWord {
  titulo: string;
  subtitulo?: string;
  secciones: SeccionWord[];
  nombreArchivo?: string;
}

const esc = (t: string | number) =>
  String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const ESTILOS = `
  body { font-family: Calibri, Arial, sans-serif; font-size: 11pt; color: #1f2937; }
  h1 { font-size: 18pt; color: #0e7490; margin: 0 0 4pt; }
  h2 { font-size: 13pt; color: #0e7490; margin: 18pt 0 6pt; border-bottom: 1px solid #a5f3fc; padding-bottom: 2pt; }
  h3 { font-size: 11pt; margin: 8pt 0 3pt; }
  p.meta { color: #64748b; font-size: 9pt; margin: 0 0 2pt; }
  table { border-collapse: collapse; width: 100%; margin: 6pt 0; }
  th { background: #0e7490; color: #ffffff; text-align: left; padding: 4pt 6pt; font-size: 10pt; }
  td { border: 1px solid #cbd5e1; padding: 3pt 6pt; font-size: 10pt; }
  tr:nth-child(even) td { background: #ecfeff; }
  .metodo { background: #f8fafc; border-left: 3pt solid #0e7490; padding: 4pt 8pt; color: #475569; font-size: 9.5pt; }
  li { margin-bottom: 2pt; }
`;

export function htmlWord(doc: DocumentoWord): string {
  const generado = new Date().toLocaleString("es-PE");
  const cuerpo = doc.secciones
    .map((s) => {
      const partes = [`<h2>${esc(s.titulo)}</h2>`];
      for (const p of s.parrafos ?? []) partes.push(`<p>${esc(p)}</p>`);
      if (s.tabla && s.tabla.filas.length) {
        partes.push(
          `<table><thead><tr>${s.tabla.columnas.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${s.tabla.filas
            .map((f) => `<tr>${f.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`)
            .join("")}</tbody></table>`,
        );
      } else if (s.tabla) {
        partes.push(`<p class="meta">Sin datos.</p>`);
      }
      if (s.lectura?.length) {
        partes.push(`<h3>Interpretación</h3><ul>${s.lectura.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>`);
      }
      if (s.metodo) partes.push(`<h3>¿Cómo se calcula?</h3><p class="metodo">${esc(s.metodo)}</p>`);
      return partes.join("\n");
    })
    .join("\n");

  return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"><title>${esc(doc.titulo)}</title>
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]-->
<style>${ESTILOS}</style></head>
<body>
<p class="meta">SISEBT · Escuela de Ingeniería de Sistemas · Universidad Nacional de Trujillo</p>
<h1>${esc(doc.titulo)}</h1>
${doc.subtitulo ? `<p class="meta">${esc(doc.subtitulo)}</p>` : ""}
<p class="meta">Generado el ${esc(generado)}</p>
${cuerpo}
</body></html>`;
}

export function descargar(contenido: BlobPart, tipo: string, nombre: string): void {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombre;
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportarReporteWord(doc: DocumentoWord): void {
  const nombre =
    doc.nombreArchivo ??
    `${doc.titulo.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}-${new Date().toISOString().slice(0, 10)}.doc`;
  // BOM: Word detecta UTF-8 y respeta tildes y eñes.
  descargar(`﻿${htmlWord(doc)}`, "application/msword", nombre);
}

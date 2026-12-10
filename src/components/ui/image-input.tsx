"use client";

import { ImageIcon, ImageUp, Trash2 } from "lucide-react";
import { type ChangeEvent, useRef } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { recortarImagen, redimensionarImagen } from "@/lib/profile-extras";
import { cn } from "@/lib/utils";

interface ImageInputProps {
  /** URL guardada, data URL nueva o null. */
  value: string | null;
  onChange: (value: string | null) => void;
  /** square: recorte cuadrado (logos, fotos); wide: portada 16:9 sin recortar. */
  shape?: "square" | "wide";
  label?: string;
}

/** Selector de imagen con previsualización. Devuelve una data URL lista para la API. */
export function ImageInput({ value, onChange, shape = "wide", label = "Subir imagen" }: ImageInputProps) {
  const input = useRef<HTMLInputElement>(null);

  async function elegir(evento: ChangeEvent<HTMLInputElement>) {
    const archivo = evento.target.files?.[0];
    evento.target.value = "";
    if (!archivo) return;
    if (!archivo.type.startsWith("image/")) return void toast.error("Selecciona una imagen (JPG, PNG o WebP)");
    if (archivo.size > 10 * 1024 * 1024) return void toast.error("La imagen no puede superar 10 MB");
    onChange(shape === "square" ? await recortarImagen(archivo, 400) : await redimensionarImagen(archivo));
  }

  return (
    <div className="flex items-center gap-4">
      <button type="button" onClick={() => input.current?.click()} aria-label={label}
        className={cn(
          "flex shrink-0 items-center justify-center overflow-hidden border border-dashed bg-muted/40 text-muted-foreground transition-colors hover:border-primary/50 hover:bg-primary/5",
          shape === "square" ? "size-24 rounded-xl" : "aspect-video w-48 rounded-lg",
        )}>
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element -- imagen de R2 o data URL local
          <img src={value} alt="Vista previa" className="size-full object-cover" />
        ) : (
          <ImageIcon aria-hidden className="size-6" />
        )}
      </button>
      <div className="flex flex-col items-start gap-1.5">
        <Button type="button" variant="outline" size="sm" onClick={() => input.current?.click()}>
          <ImageUp aria-hidden />
          {value ? "Cambiar imagen" : label}
        </Button>
        {value && (
          <Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={() => onChange(null)}>
            <Trash2 aria-hidden />
            Quitar
          </Button>
        )}
        <span className="text-xs text-muted-foreground">JPG, PNG o WebP.</span>
      </div>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={elegir} />
    </div>
  );
}

/** Miniatura para tablas y tarjetas; muestra un ícono si no hay imagen. */
export function Thumb({ src, alt, className }: { src: string | null | undefined; alt: string; className?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- imagen de R2
    <img src={src} alt={alt} loading="lazy" className={cn("shrink-0 rounded-md border object-cover", className)} />
  ) : (
    <span aria-hidden className={cn("flex shrink-0 items-center justify-center rounded-md border bg-muted/50 text-muted-foreground", className)}>
      <ImageIcon className="size-4" />
    </span>
  );
}

/** Logo de la empresa o, si no tiene, sus iniciales. */
export function CompanyLogo({ name, logo, className }: { name: string; logo?: string | null; className?: string }) {
  const iniciales = name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("");
  return logo ? (
    // eslint-disable-next-line @next/next/no-img-element -- imagen de R2
    <img src={logo} alt={`Logo de ${name}`} loading="lazy" className={cn("shrink-0 rounded-lg border bg-white object-cover", className)} />
  ) : (
    <span className={cn("flex shrink-0 items-center justify-center rounded-lg bg-muted text-xs font-semibold text-muted-foreground", className)}>
      {iniciales}
    </span>
  );
}

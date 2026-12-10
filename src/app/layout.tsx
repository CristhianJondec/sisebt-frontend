import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { ConfirmDialogHost } from "@/components/ui/confirm-dialog";
import { Toaster } from "@/components/ui/sonner";
import { QueryProvider } from "@/providers/query-provider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Sin `title` aquí: un <title> de metadata quedaría antes en el <head> y
// taparía el título por sección que renderiza AppShell.
export const metadata: Metadata = {
  description: "Sistema de Seguimiento de Egresados y Bolsa de Trabajo",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <QueryProvider>
          {children}
          <Toaster />
          <ConfirmDialogHost />
        </QueryProvider>
      </body>
    </html>
  );
}

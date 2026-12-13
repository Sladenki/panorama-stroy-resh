import type { Metadata } from "next";
import { IBM_Plex_Sans } from "next/font/google";
import { ThemeScript } from "@/components/layout/ThemeScript";
import "@/styles/globals.scss";

const plex = IBM_Plex_Sans({
  subsets: ["cyrillic", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plex",
});

export const metadata: Metadata = {
  title: "Панорама — Строительные решения",
  description: "Исполнительная документация на панорамах 360°",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" className={plex.variable} suppressHydrationWarning>
      <body>
        <ThemeScript />
        {children}
      </body>
    </html>
  );
}

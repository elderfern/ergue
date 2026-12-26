import "@fontsource/barlow/latin-400.css";
import "@fontsource/barlow/latin-600.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = { title: { default: "Ergue", template: "%s – Ergue" }, robots: { index: false } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="pt-BR"><body>{children}</body></html>;
}

// No lugar de next/link e next/navigation: as páginas vivem no #nome do endereço.
import type { AnchorHTMLAttributes } from "react";
import { useSyncExternalStore } from "react";

export const paraHash = (p: string) => "#" + (p === "/" ? "inicio" : p.slice(1).replaceAll("/", "-"));
export function caminho() {
  const h = location.hash.slice(1);
  if (!h || h === "inicio") return "/";
  return "/" + h.replace("-", "/");
}
const assinar = (f: () => void) => { addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); };
export const usePathname = () => useSyncExternalStore(assinar, caminho);
const push = (p: string) => { location.hash = paraHash(p); };
const rota = { push };
export const useRouter = () => rota;
export class Redirecionar { constructor(public para: string) {} }
export const redirect = (p: string) => { throw new Redirecionar(p); };
export const notFound = () => { throw new Redirecionar("/"); };
export default function Link({ href, ...p }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return <a href={paraHash(href)} {...p} />;
}

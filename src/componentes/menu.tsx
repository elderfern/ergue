"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { sair } from "@/app/acoes/conta";

const itens = [["/", "Início"], ["/orcamentos/novo", "Novo orçamento"], ["/orcamentos", "Orçamentos"], ["/obras", "Obras"], ["/cadastros/clientes", "Cadastros"], ["/empresa", "Empresa"]];

export function Menu() {
  const p = usePathname();
  const ativo = (h: string) =>
    h === "/" || h === "/orcamentos/novo" ? p === h : h === "/orcamentos" ? p.startsWith(h) && p !== "/orcamentos/novo" : p.startsWith(h === "/cadastros/clientes" ? "/cadastros" : h);
  return (
    <div className="menu">
      <Link href="/" className="marca"><img src="/logo/logo-fundo-escuro.svg" alt="Ergue" /></Link>
      <nav>{itens.map(([h, t]) => <Link key={h} href={h} aria-current={ativo(h) ? "page" : undefined}>{t}</Link>)}</nav>
      <form action={sair}><button>Sair</button></form>
    </div>
  );
}

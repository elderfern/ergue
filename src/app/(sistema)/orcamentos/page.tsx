import type { Metadata } from "next";
import Link from "next/link";
import { TabelaOrcamentos } from "@/componentes/listas";
import { listarOrcamentos } from "@/lib/consultas";
import { exigirLogin } from "@/lib/sessao";

export const metadata: Metadata = { title: "Orçamentos" };

export default async function Pagina() {
  await exigirLogin();
  const linhas = await listarOrcamentos();
  return (
    <>
      <div className="topo"><h1>Orçamentos</h1><Link className="botao forte" href="/orcamentos/novo">Novo orçamento</Link></div>
      <section className="painel">{linhas.length ? <TabelaOrcamentos linhas={linhas} /> : <p className="vazio">Nenhum orçamento ainda.</p>}</section>
    </>
  );
}

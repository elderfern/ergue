import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Clientes, Funcoes, Insumos, Modelos, Servicos } from "@/componentes/cadastros";
import { lerCadastros, listarClientes, listarModelos } from "@/lib/consultas";
import { exigirLogin } from "@/lib/sessao";

export const metadata: Metadata = { title: "Cadastros" };
const ABAS = { clientes: "Clientes", profissionais: "Profissionais", insumos: "Insumos", servicos: "Serviços", modelos: "Modelos de obra" };

export default async function Pagina({ params }: { params: Promise<{ aba: string }> }) {
  await exigirLogin();
  const { aba } = await params;
  if (!(aba in ABAS)) notFound();
  const c = await lerCadastros();
  return (
    <>
      <div className="topo"><h1>Cadastros</h1></div>
      <nav className="passos">{Object.entries(ABAS).map(([k, t]) => <Link key={k} href={`/cadastros/${k}`} className="botao mini" aria-current={k === aba ? "page" : undefined}>{t}</Link>)}</nav>
      {aba === "clientes" && <Clientes linhas={await listarClientes()} />}
      {aba === "profissionais" && <Funcoes linhas={c.funcoes} />}
      {aba === "insumos" && <Insumos linhas={c.insumos} />}
      {aba === "servicos" && <Servicos {...c} />}
      {aba === "modelos" && <Modelos linhas={await listarModelos()} servicos={c.servicos} />}
    </>
  );
}

import Link from "next/link";
import { ListaObras, TabelaOrcamentos } from "@/componentes/listas";
import { listarObras, listarOrcamentos } from "@/lib/consultas";
import { reais } from "@/lib/formato";
import { exigirLogin } from "@/lib/sessao";

export default async function Inicio() {
  await exigirLogin();
  const [todas, orcamentos] = await Promise.all([listarObras(), listarOrcamentos()]);
  const obras = todas.filter((o) => o.status === "andamento" || o.saldo > 0);
  const esperando = orcamentos.filter((o) => o.status === "enviado");
  const rascunhos = orcamentos.filter((o) => o.status === "rascunho");
  const soma = (k: "cobrar" | "saldo") => obras.reduce((s, o) => s + o[k], 0);
  return (
    <div className="pilha">
      <div className="topo" style={{ margin: 0 }}><h1>Início</h1><Link className="botao forte" href="/orcamentos/novo">Novo orçamento</Link></div>
      <div className="numeros">
        <div><strong>{reais(soma("cobrar"))}</strong><span>já pode cobrar</span></div>
        <div><strong>{reais(soma("saldo"))}</strong><span>total a receber</span></div>
        <div><strong>{obras.filter((o) => o.status === "andamento").length}</strong><span>obras em andamento</span></div>
        <div><strong>{esperando.length}</strong><span>orçamentos esperando resposta</span></div>
      </div>
      <section className="painel"><h2>Obras em andamento</h2>
        {obras.length ? <div><ListaObras obras={obras} /></div> : <p className="vazio">Nenhuma obra ainda. Quando um cliente aprovar o orçamento, a obra aparece aqui.</p>}
      </section>
      <section className="painel"><h2>Orçamentos esperando resposta</h2>
        {esperando.length ? <TabelaOrcamentos linhas={esperando} /> : <p className="vazio">Nenhum orçamento enviado esperando resposta.</p>}
      </section>
      {rascunhos.length > 0 && <section className="painel"><h2>Rascunhos para terminar</h2><TabelaOrcamentos linhas={rascunhos} /></section>}
    </div>
  );
}

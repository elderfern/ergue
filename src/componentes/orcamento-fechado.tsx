"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { aprovar, duplicar, enviarDocumento, novaVersao, recusar } from "@/app/acoes/orcamentos";
import { calcular, planoEquipe, temTrabalho } from "@/lib/calculo";
import type { Cliente, Obra, Orcamento, Versao } from "@/lib/consultas";
import { data, dias, numero, reais } from "@/lib/formato";
import { abrirWhatsapp, Campo, Janela, usarAcao } from "./base";
import { TabelaParcelas } from "./editor";
import { Equipe } from "./equipe";
import { Lucro } from "./lucro";
import { Status } from "./status";

type Doc = Parameters<typeof enviarDocumento>[1];

export function LinhaDocumento({ id, tipo, nome, rodar, ocupado, interno }: { id: number; tipo: Doc; nome: string; rodar: ReturnType<typeof usarAcao>["rodar"]; ocupado: boolean; interno?: boolean }) {
  return (
    <tr><td>{nome}</td><td className="acoes">
      <a className="botao mini" href={`/api/pdf/${id}/${tipo}`} target="_blank">Ver PDF</a>
      {!interno && <button className="botao mini" disabled={ocupado} onClick={() => abrirWhatsapp(rodar, () => enviarDocumento(id, tipo))}>Enviar por WhatsApp</button>}
    </td></tr>
  );
}

export function OrcamentoFechado({ orcamento: o, obra, cliente, versoes, clientes, hoje }: {
  orcamento: Orcamento; obra: Obra; cliente: Cliente; versoes: Versao[]; clientes: Cliente[]; hoje: string;
}) {
  const router = useRouter();
  const { ocupado, aviso, rodar } = usarAcao();
  const [janela, setJanela] = useState<"aprovar" | "duplicar" | null>(null);
  const [inicio, setInicio] = useState(hoje);
  const [copia, setCopia] = useState({ clienteId: cliente.id, obra: `${obra.nome} (cópia)` });
  const r = calcular(o.dados, o.margem, o.sinal);
  const irmas = versoes.filter((v) => v.tipo === o.tipo && v.numero === o.numero);
  const nova = irmas.find((v) => v.versao > o.versao);
  const abrir = (id: number) => router.push(`/orcamentos/${id}`);
  return (
    <div className="pilha">
      <div className="topo" style={{ margin: 0 }}>
        <div><h1>{obra.nome}</h1><p>{cliente.nome}{o.tipo === "aditivo" && ` · aditivo ${o.numero}`} · versão {o.versao} · <Status s={o.status} /> · enviado em {data(o.enviado_em)}{o.status === "enviado" && `, vale até ${data(o.validade)}`}</p></div>
        <div className="num"><h2>{reais(r.valor)}</h2><p>{dias(r.diasTrabalho)} de trabalho{r.diasEspera > 0 && ` + ${r.diasEspera} de espera`}</p></div>
      </div>
      {nova && <p className="aviso">Existe uma <Link href={`/orcamentos/${irmas.at(-1)!.id}`}>versão mais nova</Link> deste orçamento.</p>}
      {aviso}
      <div className="linha">
        {o.status === "enviado" && <><button className="botao forte" onClick={() => setJanela("aprovar")}>Cliente aprovou</button><button className="botao" disabled={ocupado} onClick={() => confirm("Marcar como recusado?") && rodar(() => recusar(o.id))}>Cliente recusou</button></>}
        {o.status === "aprovado" && <Link className="botao forte" href={`/obras/${obra.id}`}>Abrir a obra</Link>}
        {o.status !== "aprovado" && !nova && <button className="botao" disabled={ocupado} onClick={() => rodar(() => novaVersao(o.id), abrir)}>Fazer nova versão</button>}
        <button className="botao" onClick={() => setJanela("duplicar")}>Duplicar para outra obra</button>
      </div>
      <Lucro dados={o.dados} r={r} margem={o.margem} />
      <section className="painel"><h2>Etapas</h2>
        <div className="rolar"><table>
          <thead><tr><th>Etapa</th><th>Serviços</th><th className="num">Dias</th><th className="num">Valor</th></tr></thead>
          <tbody>{r.etapas.map((e, n) => temTrabalho(e) && (
            <tr key={e.id}><td><b>{e.nome}</b></td><td>{o.dados.etapas[n].itens.map((i, k) => e.itens[k].quantidade > 0 && <div key={i.id}>{i.nome}, {numero(e.itens[k].quantidade)} {i.unidade}</div>)}</td>
              <td className="num">{e.dias}{e.espera > 0 && <div className="fraco">+ {e.espera} de espera</div>}</td><td className="num">{reais(e.valor)}</td></tr>))}
          </tbody>
        </table></div>
      </section>
      <Equipe grupos={planoEquipe(o.dados, r)} />
      <div className="duas">
        <section className="painel"><h2>Parcelas</h2><TabelaParcelas r={r} /></section>
        <section className="painel"><h2>Documentos</h2><table><tbody>
          <LinhaDocumento id={o.id} tipo="orcamento" nome="Orçamento" rodar={rodar} ocupado={ocupado} />
          {r.insumos.length > 0 && <LinhaDocumento id={o.id} tipo="insumos" nome="Lista de insumos" rodar={rodar} ocupado={ocupado} />}
          {r.etapas.some((e) => e.insumos.some((i) => i.cortes.length)) && <LinhaDocumento interno id={o.id} tipo="corte" nome="Lista de corte (serralheiro)" rodar={rodar} ocupado={ocupado} />}
        </tbody></table></section>
      </div>
      {irmas.length > 1 && <section className="painel"><h2>Versões</h2><table><tbody>{irmas.map((v) => (
        <tr key={v.id}><td>{v.id === o.id ? <b>Versão {v.versao}</b> : <Link href={`/orcamentos/${v.id}`}>Versão {v.versao}</Link>}</td><td><Status s={v.status} /></td><td className="num">{reais(v.valor)}</td></tr>))}</tbody></table></section>}

      {janela === "aprovar" && <Janela titulo="Cliente aprovou" fechar={() => setJanela(null)}>
        <form className="form" onSubmit={(e) => { e.preventDefault(); rodar(() => aprovar(o.id, inicio), (id) => router.push(`/obras/${id}`)); }}>
          {o.tipo === "original" ? <Campo rotulo="Quando a obra começa?" dica="O cronograma e o contrato usam esta data. Dá para mudar até a primeira etapa começar."><input type="date" required value={inicio} onChange={(e) => setInicio(e.target.value)} /></Campo> : <p>As etapas do aditivo entram no fim do cronograma da obra, com parcelas próprias.</p>}
          {aviso}<div><button className="botao forte" disabled={ocupado}>Aprovar orçamento</button></div>
        </form></Janela>}
      {janela === "duplicar" && <Janela titulo="Duplicar para outra obra" fechar={() => setJanela(null)}>
        <form className="form" onSubmit={(e) => { e.preventDefault(); rodar(() => duplicar(o.id, copia.clienteId, copia.obra), abrir); }}>
          <Campo rotulo="Cliente"><select value={copia.clienteId} onChange={(e) => setCopia({ ...copia, clienteId: Number(e.target.value) })}>{clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Campo>
          <Campo rotulo="Nome da obra"><input required value={copia.obra} onChange={(e) => setCopia({ ...copia, obra: e.target.value })} /></Campo>
          {aviso}<div><button className="botao forte" disabled={ocupado}>Duplicar orçamento</button></div>
        </form></Janela>}
    </div>
  );
}

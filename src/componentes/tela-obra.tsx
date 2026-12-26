"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { anexarFoto, cobrar, concluirEtapa, darBaixa, desfazerEtapa, iniciarEtapa, mudarInicio, registrarAtraso, salvarObra, tirarBaixa, tirarFoto } from "@/app/acoes/obras";
import { criarAditivo } from "@/app/acoes/orcamentos";
import type { GrupoEquipe } from "@/lib/calculo";
import type { EtapaObra, ObraCompleta, Parcela } from "@/lib/consultas";
import { diferenca } from "@/lib/cronograma";
import { data, dias, pessoas, reais } from "@/lib/formato";
import { abrirWhatsapp, Arquivo, Campo, IMAGEM, Janela, Marcar, Numero, PLANTA, usarAcao } from "./base";
import { Equipe } from "./equipe";
import { LinhaDocumento } from "./orcamento-fechado";
import { Status } from "./status";

type J = { t: "iniciar" | "concluir" | "atraso"; e: EtapaObra } | { t: "cobrar" | "baixa"; p: Parcela } | { t: "inicio" | "editar" };

export function TelaObra({ o, hoje, equipe }: { o: ObraCompleta; hoje: string; equipe: GrupoEquipe[] }) {
  const router = useRouter();
  const { ocupado, aviso, rodar } = usarAcao();
  const [j, setJ] = useState<J | null>(null);
  const { obra, cliente, etapas, parcelas } = o;
  const total = parcelas.reduce((s, p) => s + p.valor, 0), pago = parcelas.reduce((s, p) => s + p.pago, 0);
  const original = o.versoes.find((v) => v.tipo === "original" && v.status === "aprovado")!;
  const aditivos = o.versoes.filter((v) => v.tipo === "aditivo");
  const fechar = () => setJ(null);
  return (
    <div className="pilha">
      <div className="topo" style={{ margin: 0 }}>
        <div><h1>{obra.nome}</h1><p>{cliente.nome} · {obra.endereco || cliente.endereco || "sem endereço"} · <Status s={obra.status} /></p></div>
        <div className="linha">
          {obra.planta_id && <a className="botao" href={`/api/arquivo/${obra.planta_id}`} target="_blank">Ver planta</a>}
          <button className="botao" onClick={() => setJ({ t: "editar" })}>Editar obra</button>
          <button className="botao" disabled={ocupado} onClick={() => rodar(() => criarAditivo(obra.id), (id) => router.push(`/orcamentos/${id}`))}>Fazer aditivo</button>
        </div>
      </div>
      {!j && aviso}
      <div className="numeros">
        <div><strong>{reais(total - pago)}</strong><span>a receber</span></div>
        <div><strong>{reais(pago)}</strong><span>recebido de {reais(total)}</span></div>
        <div><strong>{data(o.fim)}</strong><span>{obra.status === "concluida" ? "término" : "término previsto"}</span></div>
        <div><strong>{o.atraso ? dias(o.atraso) : "No prazo"}</strong><span>{o.atraso ? "de atraso" : `${etapas.some((e) => e.iniciada_em) ? "começou" : "começa"} em ${data(obra.inicio)}`}</span></div>
      </div>

      <section className="painel"><div className="entre"><h2>Etapas</h2>{!etapas.some((e) => e.iniciada_em) && <button className="link" onClick={() => setJ({ t: "inicio" })}>Mudar data de início</button>}</div>
        <div className="rolar"><table>
          <thead><tr><th>Etapa</th><th>Datas</th><th>Situação</th><th>Fotos</th><th /></tr></thead>
          <tbody>{etapas.map((e) => (
            <tr key={e.id}>
              <td><b>{e.nome}</b>{e.aditivo && " (aditivo)"}<div className="fraco">{dias(e.dias)}, {pessoas(e.pessoas)}{e.espera > 0 && `, ${e.espera} de espera`}</div></td>
              <td>{data(e.inicio)} a {data(e.fim)}{e.previsto_fim && e.previsto_fim !== e.fim && <div className="fraco">combinado: até {data(e.previsto_fim)}</div>}</td>
              <td>{e.concluida_em ? <span className="etiqueta verde">concluída</span> : e.iniciada_em ? <span className="etiqueta laranja">em andamento</span> : <span className="etiqueta">não começou</span>}{e.atraso > 0 && <div className="fraco">+ {dias(e.atraso)}{e.atraso_motivo && `: ${e.atraso_motivo}`}</div>}</td>
              <td><div className="fotos">{e.fotos.map((f) => <figure key={f}><a href={`/api/arquivo/${f}`} target="_blank"><img src={`/api/arquivo/${f}`} alt={`Foto de ${e.nome}`} /></a><button className="link perigo fraco" onClick={() => confirm("Excluir esta foto?") && rodar(() => tirarFoto(f))}>Excluir</button></figure>)}</div>
                {e.iniciada_em && <Arquivo rotulo="Adicionar foto" aceita={IMAGEM} varios enviado={(id) => rodar(() => anexarFoto(e.id, id))} />}</td>
              <td className="acoes">
                {!e.concluida_em && <><button className="botao mini forte" onClick={() => setJ({ t: e.iniciada_em ? "concluir" : "iniciar", e })}>{e.iniciada_em ? "Marcar concluída" : "Marcar início"}</button> <button className="botao mini" onClick={() => setJ({ t: "atraso", e })}>Atraso</button></>}
                {(e.iniciada_em || e.concluida_em) && <div><button className="link fraco" disabled={ocupado} onClick={() => rodar(() => desfazerEtapa(e.id))}>{e.concluida_em ? "Reabrir etapa" : "Desfazer início"}</button></div>}
              </td>
            </tr>))}
          </tbody>
        </table></div>
      </section>

      <Equipe grupos={equipe} />

      <section className="painel"><h2>Cronograma</h2><Gantt etapas={etapas} fim={o.fim} hoje={hoje} /></section>

      <section className="painel"><h2>Parcelas</h2>
        <div className="rolar"><table>
          <thead><tr><th>Parcela</th><th>Situação</th><th>Vencimento</th><th className="num">Valor</th><th className="num">Falta</th><th /></tr></thead>
          <tbody>{parcelas.map((p) => {
            const falta = p.valor - p.pago;
            return (
              <tr key={p.id}><td><b>{p.descricao}</b>{p.pagamentos.map((g) => <div className="fraco" key={g.id}>{reais(g.valor)} em {data(g.data)} <button className="link perigo" disabled={ocupado} onClick={() => confirm(`Tirar a baixa de ${reais(g.valor)}?`) && rodar(() => tirarBaixa(g.id))}>Tirar baixa</button></div>)}</td>
                <td>{falta === 0 ? <span className="etiqueta verde">paga</span> : !p.vencimento ? <span className="etiqueta">espera a etapa</span> : p.vencimento < hoje ? <span className="etiqueta vermelho">vencida</span> : <span className="etiqueta laranja">{p.pago ? "paga em parte" : "a receber"}</span>}{p.cobrada_em && falta > 0 && <div className="fraco">cobrada em {data(p.cobrada_em)}</div>}</td>
                <td>{data(p.vencimento)}</td><td className="num">{reais(p.valor)}</td><td className="num">{reais(falta)}</td>
                <td className="acoes">{falta > 0 && <>{p.vencimento && <button className="botao mini forte" onClick={() => setJ({ t: "cobrar", p })}>Cobrar</button>} <button className="botao mini" onClick={() => setJ({ t: "baixa", p })}>Dar baixa</button></>}</td></tr>
            );
          })}</tbody>
        </table></div>
      </section>

      <div className="duas">
        <section className="painel"><h2>Documentos</h2><table><tbody>
          <LinhaDocumento id={original.id} tipo="contrato" nome="Contrato" rodar={rodar} ocupado={ocupado} />
          <LinhaDocumento id={original.id} tipo="cronograma" nome="Cronograma" rodar={rodar} ocupado={ocupado} />
          <LinhaDocumento id={original.id} tipo="orcamento" nome="Orçamento" rodar={rodar} ocupado={ocupado} />
          <LinhaDocumento id={original.id} tipo="insumos" nome="Lista de insumos" rodar={rodar} ocupado={ocupado} />
          {aditivos.filter((a) => a.status === "aprovado").map((a) => <LinhaDocumento key={a.id} id={a.id} tipo="aditivo" nome={`Termo aditivo ${a.numero}`} rodar={rodar} ocupado={ocupado} />)}
        </tbody></table></section>
        <section className="painel"><h2>Aditivos</h2>{aditivos.length ? <table><tbody>{aditivos.map((a) => <tr key={a.id}><td><Link href={`/orcamentos/${a.id}`}>Aditivo {a.numero}{a.versao > 1 && `, versão ${a.versao}`}</Link></td><td><Status s={a.status} /></td><td className="num">{reais(a.valor)}</td></tr>)}</tbody></table> : <p className="fraco">Mudou o escopo depois do contrato? Faça um aditivo, com valor e prazo próprios.</p>}</section>
      </div>
      {j && <Janelas key={j.t} j={j} o={o} hoje={hoje} fechar={fechar} />}
    </div>
  );
}

function Gantt({ etapas, fim, hoje }: { etapas: EtapaObra[]; fim: string; hoje: string }) {
  const inicio = etapas.reduce((m, e) => (e.inicio < m ? e.inicio : m), etapas[0].inicio);
  const n = diferenca(inicio, fim) + 1;
  const x = (d: string) => `${(diferenca(inicio, d) / n) * 100}%`;
  return (
    <div className="rolar"><table className="gantt"><thead><tr><th style={{ width: "14rem" }}>Etapa</th><th><span className="entre"><span>{data(inicio)}</span><span>{data(fim)}</span></span></th></tr></thead>
      <tbody>{etapas.map((e) => <tr key={e.id}><td>{e.nome}</td><td><div className="dia" title={`${data(e.inicio)} a ${data(e.fim)}`}>
        <i className={e.concluida_em ? "feita" : e.iniciada_em ? "" : "depois"} style={{ left: x(e.inicio), width: `${((diferenca(e.inicio, e.fim) + 1) / n) * 100}%` }} />{hoje >= inicio && hoje <= fim && <b style={{ left: x(hoje) }} />}</div></td></tr>)}</tbody>
    </table><p className="fraco">Verde: concluída. Laranja: em andamento. Cinza: prevista. A linha escura é hoje.</p></div>
  );
}

function Janelas({ j, o, hoje, fechar }: { j: J; o: ObraCompleta; hoje: string; fechar: () => void }) {
  const { ocupado, aviso, rodar } = usarAcao();
  const [dia, setDia] = useState(j.t === "inicio" ? o.obra.inicio! : hoje);
  const [valor, setValor] = useState(j.t === "baixa" ? j.p.valor - j.p.pago : 0);
  const [atraso, setAtraso] = useState(j.t === "atraso" ? { dias: j.e.atraso, motivo: j.e.atraso_motivo } : { dias: 0, motivo: "" });
  const etapa = j.t === "cobrar" ? o.etapas.find((e) => e.id === j.p.etapa_id) : undefined;
  const [fotos, setFotos] = useState(!!etapa?.fotos.length);
  const [ob, setOb] = useState({ nome: o.obra.nome, endereco: o.obra.endereco, plantaId: o.obra.planta_id });
  const campoDia = (rotulo: string, livre = false) => <Campo rotulo={rotulo}><input type="date" required max={livre ? undefined : hoje} value={dia} onChange={(e) => setDia(e.target.value)} /></Campo>;
  const form = (titulo: string, botao: string, enviar: () => unknown, corpo: React.ReactNode) => (
    <Janela titulo={titulo} fechar={fechar}><form className="form" onSubmit={(e) => { e.preventDefault(); enviar(); }}>{corpo}{aviso}<div><button className="botao forte" disabled={ocupado}>{botao}</button></div></form></Janela>
  );
  switch (j.t) {
    case "iniciar": return form(`Início: ${j.e.nome}`, "Marcar início", () => rodar(() => iniciarEtapa(j.e.id, dia), fechar), campoDia("Começou em"));
    case "concluir": return form(`Conclusão: ${j.e.nome}`, "Marcar concluída", () => rodar(() => concluirEtapa(j.e.id, dia), fechar), <>{campoDia("Terminou em")}<p>A parcela desta etapa fica pronta para cobrar, e as datas das próximas etapas são recalculadas.</p></>);
    case "atraso": return form(`Atraso: ${j.e.nome}`, "Salvar atraso", () => rodar(() => registrarAtraso(j.e.id, atraso.dias, atraso.motivo), fechar), <>
      <Campo rotulo="Dias de trabalho perdidos, no total"><Numero inteiro valor={atraso.dias} mudar={(v) => setAtraso({ ...atraso, dias: v ?? 0 })} sufixo="dias" /></Campo>
      <Campo rotulo="Motivo"><input value={atraso.motivo} placeholder="Chuva, cliente não comprou o material" onChange={(e) => setAtraso({ ...atraso, motivo: e.target.value })} /></Campo></>);
    case "cobrar": return form(`Cobrar: ${j.p.descricao}`, "Abrir o WhatsApp", async () => { if (await abrirWhatsapp(rodar, () => cobrar(j.p.id, fotos))) fechar(); }, <>
      <p>Cobrança de <b>{reais(j.p.valor - j.p.pago)}</b> para {o.cliente.nome}, com obra, etapa, valor e chave Pix.</p>
      {!!etapa?.fotos.length && <Marcar valor={fotos} mudar={setFotos}>Mandar o link das fotos da etapa</Marcar>}</>);
    case "baixa": return form(`Dar baixa: ${j.p.descricao}`, "Dar baixa", () => rodar(() => darBaixa(j.p.id, valor, dia), fechar), <><Campo rotulo="Valor recebido (R$)" dica="Se veio só uma parte, digite o que entrou."><Numero dinheiro valor={valor} mudar={(v) => setValor(v ?? 0)} /></Campo>{campoDia("Recebido em")}</>);
    case "inicio": return form("Mudar data de início", "Salvar data", () => rodar(() => mudarInicio(o.obra.id, dia), fechar), campoDia("A obra começa em", true));
    case "editar": return form("Editar obra", "Salvar obra", () => rodar(() => salvarObra(o.obra.id, ob), fechar), <>
      <Campo rotulo="Nome da obra"><input required value={ob.nome} onChange={(e) => setOb({ ...ob, nome: e.target.value })} /></Campo>
      <Campo rotulo="Endereço" dica="Em branco, usa o do cliente."><input value={ob.endereco} onChange={(e) => setOb({ ...ob, endereco: e.target.value })} /></Campo>
      <Arquivo rotulo={ob.plantaId ? "Trocar planta" : "Anexar planta"} aceita={PLANTA} enviado={(id) => setOb((x) => ({ ...x, plantaId: id }))} /></>);
  }
}

"use client";
import { useState, type ReactNode } from "react";
import { excluir, excluirCliente, salvarFuncao, salvarInsumo, salvarModelo, salvarServico } from "@/app/acoes/cadastros";
import type { Resposta } from "@/lib/acao";
import type { Base } from "@/lib/calculo";
import type { Cliente, EtapaModelo, Funcao, Insumo, Modelo, Servico } from "@/lib/consultas";
import { ehCorte, type Por } from "@/lib/corte";
import { documento, numero, reais, telefone } from "@/lib/formato";
import { Campo, Janela, Marcar, Numero, usarAcao } from "./base";
import { BASES } from "./editor";
import { FormCliente } from "./form-cliente";

type Rascunho<T> = Omit<T, "id" | "conferido"> & { id?: number };

/** Tabela com janela de edição, igual para todos os cadastros. */
function Lista<T extends { id: number; nome: string }>({ linhas, novo, colunas, celulas, form, ajuda, tipo }: {
  linhas: T[]; novo: string; colunas: string[]; celulas: (x: T) => ReactNode[]; form: (x: T | undefined, fechar: () => void) => ReactNode; ajuda?: ReactNode;
  tipo?: Parameters<typeof excluir>[0];
}) {
  const [aberto, setAberto] = useState<T | "novo" | null>(null);
  const { aviso, rodar, ocupado } = usarAcao();
  const fechar = () => setAberto(null);
  return (
    <section className="painel pilha">
      <div className="entre"><div style={{ maxWidth: "44rem" }}>{ajuda}</div><button className="botao forte" onClick={() => setAberto("novo")}>{novo}</button></div>
      {aviso}
      {linhas.length ? <div className="rolar"><table><thead><tr>{colunas.map((c) => <th key={c}>{c}</th>)}<th /></tr></thead>
        <tbody>{linhas.map((x) => <tr key={x.id}>{celulas(x).map((c, i) => <td key={i}>{c}</td>)}<td className="acoes"><button className="botao mini" onClick={() => setAberto(x)}>Editar</button>
          {tipo && <button className="botao mini perigo" disabled={ocupado} onClick={() => confirm(`Excluir “${x.nome}”?`) && rodar(() => excluir(tipo, x.id))}>Excluir</button>}</td></tr>)}</tbody></table></div>
        : <p className="vazio">Nada cadastrado ainda.</p>}
      {aberto && <Janela titulo={aberto === "novo" ? novo : aberto.nome} fechar={fechar}>{form(aberto === "novo" ? undefined : aberto, fechar)}</Janela>}
    </section>
  );
}

function Formulario({ salvar, fechar, children }: { salvar: () => Promise<Resposta<unknown>>; fechar: () => void; children: ReactNode }) {
  const { ocupado, aviso, rodar } = usarAcao();
  return <form className="form" onSubmit={(e) => { e.preventDefault(); rodar(salvar, fechar); }}>{children}{aviso}<div><button className="botao forte" disabled={ocupado}>Salvar</button></div></form>;
}
const Exemplo = () => <span className="etiqueta laranja">número de exemplo, confira</span>;

export function Clientes({ linhas }: { linhas: Cliente[] }) {
  return <Lista linhas={linhas} novo="Cadastrar cliente" colunas={["Nome", "WhatsApp", "CPF ou CNPJ", "Endereço"]}
    celulas={(c) => [<b key="n">{c.nome}</b>, telefone(c.whatsapp), c.documento ? documento(c.documento) : "–", c.endereco || "–"]}
    form={(c, fechar) => <><FormCliente cliente={c} salvo={fechar} />{c && <ApagarCliente cliente={c} fechar={fechar} />}</>} />;
}
function ApagarCliente({ cliente, fechar }: { cliente: Cliente; fechar: () => void }) {
  const [nome, setNome] = useState("");
  const { ocupado, aviso, rodar } = usarAcao();
  return (
    <details><summary>Apagar este cliente</summary><div className="form">
      <p>Apaga para sempre o cliente e todas as obras, orçamentos, contratos, pagamentos e fotos dele. Se há contrato em vigor, baixe os documentos antes.</p>
      <Campo rotulo={`Para confirmar, digite: ${cliente.nome}`}><input value={nome} onChange={(e) => setNome(e.target.value)} /></Campo>{aviso}
      <div><button className="botao perigo" disabled={ocupado || nome.trim() !== cliente.nome} onClick={() => rodar(() => excluirCliente(cliente.id), fechar)}>Apagar cliente e tudo dele</button></div></div></details>
  );
}

export function Funcoes({ linhas }: { linhas: Funcao[] }) {
  return <Lista linhas={linhas} tipo="funcao" novo="Cadastrar função" colunas={["Função", "Diária"]} ajuda="Mudar a diária não altera orçamentos já enviados."
    celulas={(f) => [<b key="n">{f.nome}</b>, <span key="d">{reais(f.diaria)} {!f.conferido && <Exemplo />}</span>]} form={(f, fechar) => <FormFuncao f={f} fechar={fechar} />} />;
}
function FormFuncao({ f, fechar }: { f?: Funcao; fechar: () => void }) {
  const [d, setD] = useState<Rascunho<Funcao>>({ id: f?.id, nome: f?.nome ?? "", diaria: f?.diaria ?? 0 });
  return <Formulario salvar={() => salvarFuncao(d)} fechar={fechar}>
    <Campo rotulo="Função"><input required value={d.nome} onChange={(e) => setD({ ...d, nome: e.target.value })} /></Campo>
    <Campo rotulo="Diária (R$)"><Numero dinheiro valor={d.diaria} mudar={(v) => setD({ ...d, diaria: v ?? 0 })} /></Campo></Formulario>;
}

export function Insumos({ linhas }: { linhas: Insumo[] }) {
  return <Lista linhas={linhas} tipo="insumo" novo="Cadastrar insumo" colunas={["Insumo", "Medido em", "Embalagem", "Perda", "Preço"]} ajuda="O preço é opcional e serve só como estimativa de gasto do cliente."
    celulas={(i) => [<b key="n">{i.nome}</b>, i.unidade, `${i.embalagem_nome} (${numero(i.embalagem_qtd)} ${i.unidade})`, `${numero(i.perda)}%`, i.preco === null ? "–" : reais(i.preco)]}
    form={(i, fechar) => <FormInsumo i={i} fechar={fechar} />} />;
}
function FormInsumo({ i, fechar }: { i?: Insumo; fechar: () => void }) {
  const [d, setD] = useState<Rascunho<Insumo>>(i ?? { nome: "", unidade: "unidade", embalagem_nome: "unidade", embalagem_qtd: 1, perda: 5, preco: null });
  return <Formulario salvar={() => salvarInsumo(d)} fechar={fechar}>
    <Campo rotulo="Insumo"><input required value={d.nome} onChange={(e) => setD({ ...d, nome: e.target.value })} /></Campo>
    <div className="grade">
      <Campo rotulo="Medido em"><input required list="unidades" value={d.unidade} onChange={(e) => setD({ ...d, unidade: e.target.value })} /></Campo>
      <Campo rotulo="Vendido em" dica="Exemplo: saco 50 kg"><input required value={d.embalagem_nome} onChange={(e) => setD({ ...d, embalagem_nome: e.target.value })} /></Campo>
      <Campo rotulo="Quanto vem na embalagem"><Numero valor={d.embalagem_qtd} mudar={(v) => setD({ ...d, embalagem_qtd: v ?? 0 })} sufixo={d.unidade} /></Campo>
    </div>
    <datalist id="unidades">{["unidade", "saco", "kg", "m²", "m³", "metro", "litro"].map((u) => <option key={u} value={u} />)}</datalist>
    <div className="grade"><Campo rotulo="Perda"><Numero valor={d.perda} mudar={(v) => setD({ ...d, perda: v ?? 0 })} sufixo="%" /></Campo>
      <Campo rotulo="Preço da embalagem (R$)" dica="Opcional"><Numero dinheiro vazio valor={d.preco} mudar={(v) => setD({ ...d, preco: v })} /></Campo></div></Formulario>;
}

const COMO: Record<Por, string> = {
  quantidade: "por unidade do serviço", peca: "por peça", contorno: "quadro em volta da peça", largura: "na largura da peça",
  vertical: "barras em pé, a cada", horizontal: "barras deitadas, a cada",
};
const sufixoDe = (por: Por, unidade = "") => (por === "vertical" || por === "horizontal" ? "cm" : ehCorte(por) ? "vez(es)" : unidade);

type C = { funcoes: Funcao[]; insumos: Insumo[]; servicos: Servico[] };
export function Servicos(c: C) {
  const nome = (xs: { id: number; nome: string }[], id: number) => xs.find((x) => x.id === id)?.nome;
  return <Lista linhas={c.servicos} tipo="servico" novo="Cadastrar serviço" colunas={["Serviço", "Rendimento por dia", "Equipe", "Insumos por unidade"]}
    ajuda="Estes números fazem a conta do orçamento. Os marcados como exemplo precisam ser conferidos: abra, ajuste e salve."
    celulas={(s) => [<span key="n"><b>{s.nome}</b>{!s.conferido && <><br /><Exemplo /></>}</span>, `${numero(s.rendimento)} ${s.unidade}`, s.equipe.map((e) => `${e.pessoas} ${nome(c.funcoes, e.id)}`).join(", ") || "–",
      s.insumos.map((i) => `${nome(c.insumos, i.id)} ${i.por === "quantidade" ? numero(i.consumo, 4) : `(${COMO[i.por]}${i.por === "vertical" || i.por === "horizontal" ? ` ${numero(i.consumo)} cm` : ` × ${numero(i.consumo)}`})`}`).join(", ") || "–"]}
    form={(s, fechar) => <FormServico s={s} c={c} fechar={fechar} />} />;
}
function FormServico({ s, c, fechar }: { s?: Servico; c: C; fechar: () => void }) {
  const [d, setD] = useState<Rascunho<Servico>>(s ? { id: s.id, nome: s.nome, unidade: s.unidade, rendimento: s.rendimento, insumos: s.insumos, equipe: s.equipe } : { nome: "", unidade: "m²", rendimento: 0, insumos: [], equipe: [] });
  const livre = <T extends { id: number }>(todos: T[], usados: { id: number }[], atual?: number) => todos.filter((t) => t.id === atual || !usados.some((u) => u.id === t.id));
  return <Formulario salvar={() => salvarServico(d)} fechar={fechar}>
    <div className="grade"><Campo rotulo="Serviço"><input required value={d.nome} onChange={(e) => setD({ ...d, nome: e.target.value })} /></Campo>
      <Campo rotulo="Medido em"><input required value={d.unidade} onChange={(e) => setD({ ...d, unidade: e.target.value })} /></Campo>
      <Campo rotulo="Quanto a equipe faz por dia"><Numero valor={d.rendimento} mudar={(v) => setD({ ...d, rendimento: v ?? 0 })} sufixo={d.unidade} /></Campo></div>
    <h3>Equipe</h3>
    {d.equipe.map((e, i) => <div className="linha" key={e.id}><div style={{ flex: 1 }}><select aria-label="Função" value={e.id} onChange={(x) => setD({ ...d, equipe: d.equipe.map((y, k) => (k === i ? { ...y, id: Number(x.target.value) } : y)) })}>{livre(c.funcoes, d.equipe, e.id).map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}</select></div>
      <div style={{ width: "10rem" }}><Numero inteiro valor={e.pessoas} rotulo="Pessoas" sufixo="pessoas" mudar={(v) => setD({ ...d, equipe: d.equipe.map((y, k) => (k === i ? { ...y, pessoas: v ?? 0 } : y)) })} /></div>
      <button type="button" className="link perigo" onClick={() => setD({ ...d, equipe: d.equipe.filter((_, k) => k !== i) })}>Tirar</button></div>)}
    {livre(c.funcoes, d.equipe).length > 0 && <div><button type="button" className="botao mini" onClick={() => setD({ ...d, equipe: [...d.equipe, { id: livre(c.funcoes, d.equipe)[0].id, pessoas: 1 }] })}>Adicionar função</button></div>}
    <h3>Insumos</h3><p className="fraco">O que não é “por unidade do serviço” usa as medidas de cada peça de serralheria. As barras são contadas pelo encaixe dos cortes, sem somar perda.</p>
    {d.insumos.map((e, i) => <div className="linha" key={e.id}><div style={{ flex: 1 }}><select aria-label="Insumo" value={e.id} onChange={(x) => setD({ ...d, insumos: d.insumos.map((y, k) => (k === i ? { ...y, id: Number(x.target.value) } : y)) })}>{livre(c.insumos, d.insumos, e.id).map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}</select></div>
      <div style={{ width: "14rem" }}><select aria-label="Como conta" value={e.por} onChange={(x) => setD({ ...d, insumos: d.insumos.map((y, k) => (k === i ? { ...y, por: x.target.value as Por } : y)) })}>{Object.entries(COMO).map(([k, t]) => <option key={k} value={k}>{k === "quantidade" ? `por ${d.unidade || "unidade"}` : t}</option>)}</select></div>
      <div style={{ width: "9rem" }}><Numero valor={e.consumo} rotulo="Consumo" sufixo={sufixoDe(e.por, c.insumos.find((x) => x.id === e.id)?.unidade)} mudar={(v) => setD({ ...d, insumos: d.insumos.map((y, k) => (k === i ? { ...y, consumo: v ?? 0 } : y)) })} /></div>
      <button type="button" className="link perigo" onClick={() => setD({ ...d, insumos: d.insumos.filter((_, k) => k !== i) })}>Tirar</button></div>)}
    {livre(c.insumos, d.insumos).length > 0 && <div><button type="button" className="botao mini" onClick={() => setD({ ...d, insumos: [...d.insumos, { id: livre(c.insumos, d.insumos)[0].id, consumo: 0, por: "quantidade" }] })}>Adicionar insumo</button></div>}
  </Formulario>;
}

export function Modelos({ linhas, servicos }: { linhas: Modelo[]; servicos: Servico[] }) {
  return <Lista linhas={linhas} tipo="modelo" novo="Criar modelo" colunas={["Modelo", "Etapas"]} ajuda="O modelo traz as etapas e os serviços prontos para um orçamento novo. Mudar o modelo não altera orçamentos já criados."
    celulas={(m) => [<b key="n">{m.nome}</b>, m.etapas.map((e) => e.nome).join(", ")]} form={(m, fechar) => <FormModelo m={m} servicos={servicos} fechar={fechar} />} />;
}
function FormModelo({ m, servicos, fechar }: { m?: Modelo; servicos: Servico[]; fechar: () => void }) {
  const [d, setD] = useState<Rascunho<Modelo>>(m ?? { nome: "", etapas: [{ nome: "", espera: 0, paralela: false, servicos: [] }] });
  const et = (i: number, p: Partial<EtapaModelo>) => setD({ ...d, etapas: d.etapas.map((e, k) => (k === i ? { ...e, ...p } : e)) });
  const subir = (i: number) => { const n = [...d.etapas]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; setD({ ...d, etapas: n }); };
  return <Formulario salvar={() => salvarModelo(d)} fechar={fechar}>
    <Campo rotulo="Nome do modelo"><input required value={d.nome} onChange={(e) => setD({ ...d, nome: e.target.value })} /></Campo>
    {d.etapas.map((e, i) => <div key={i} className="ambiente form">
      <div className="grade"><Campo rotulo={`Etapa ${i + 1}`}><input required value={e.nome} onChange={(x) => et(i, { nome: x.target.value })} /></Campo><Campo rotulo="Espera depois"><Numero inteiro valor={e.espera} mudar={(v) => et(i, { espera: v ?? 0 })} sufixo="dias" /></Campo></div>
      {e.servicos.map((s, k) => { const mudar = (p: Partial<typeof s>) => et(i, { servicos: e.servicos.map((y, w) => (w === k ? { ...y, ...p } : y)) }); return <div className="linha" key={k}>
        <b style={{ flex: 1 }}>{servicos.find((x) => x.id === s.servicoId)?.nome ?? "Serviço excluído"}</b>
        <div style={{ width: "13rem" }}><select aria-label="Medida usada" value={s.base} onChange={(x) => mudar({ base: x.target.value as Base })}>{Object.entries(BASES).map(([b, t]) => <option key={b} value={b}>{t}</option>)}</select></div>
        <button type="button" className="link perigo" onClick={() => et(i, { servicos: e.servicos.filter((_, w) => w !== k) })}>Tirar</button></div>; })}
      <select aria-label="Adicionar serviço" value="" onChange={(x) => et(i, { servicos: [...e.servicos, { servicoId: Number(x.target.value), base: "piso", fator: 1 }] })}><option value="">Adicionar serviço…</option>{servicos.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}</select>
      <div className="linha">{i > 0 && <><Marcar valor={e.paralela} mudar={(v) => et(i, { paralela: v })}>Junto com a etapa anterior</Marcar><button type="button" className="botao mini" onClick={() => subir(i)}>Subir</button></>}
        <button type="button" className="link perigo" onClick={() => setD({ ...d, etapas: d.etapas.filter((_, k) => k !== i) })}>Excluir etapa</button></div>
    </div>)}
    <div><button type="button" className="botao mini" onClick={() => setD({ ...d, etapas: [...d.etapas, { nome: "", espera: 0, paralela: false, servicos: [] }] })}>Adicionar etapa</button></div>
  </Formulario>;
}

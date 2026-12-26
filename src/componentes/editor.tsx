"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { salvarObra } from "@/app/acoes/obras";
import { enviarOrcamento, excluirRascunho, salvarRascunho } from "@/app/acoes/orcamentos";
import { calcular, medirAmbiente, planoEquipe, type Ambiente, type Base, type Dados, type Etapa, type Item, type Resultado } from "@/lib/calculo";
import type { Cliente, Modelo, Obra, Orcamento } from "@/lib/consultas";
import { copiarServico, novaEtapa, novoItem, type Cadastros } from "@/lib/copia";
import { barrasNoVao, type Peca } from "@/lib/corte";
import type { Rascunho } from "@/lib/esquemas";
import { dias, numero, pessoas, reais } from "@/lib/formato";
import { Equipe } from "./equipe";
import { Lucro } from "./lucro";
import { abrirWhatsapp, Arquivo, Campo, Janela, Marcar, Numero, PLANTA, usarAcao } from "./base";

export const BASES: Record<Base, string> = {
  piso: "área do piso", parede: "parede a levantar", revestimento: "face interna das paredes", perimetro: "perímetro", digitada: "digitar", pecas: "peças (serralheria)",
};

const trocar = <T extends { id: string }>(xs: T[], id: string, p: Partial<T>) => xs.map((x) => (x.id === id ? { ...x, ...p } : x));
const mover = <T,>(xs: T[], i: number, para: number) => { const n = [...xs]; n.splice(para, 0, ...n.splice(i, 1)); return n; };

export function Editor({ orcamento: o, obra, cliente, cadastros, modelos, planta: plantaSalva }: {
  orcamento: Orcamento; obra: Obra; cliente: Cliente; cadastros: Cadastros; modelos: Modelo[]; planta: { id: string; mime: string } | null;
}) {
  const router = useRouter();
  const [d, setD] = useState<Rascunho>({ margem: o.margem, sinal: o.sinal, validade_dias: o.validade_dias, nao_incluido: o.nao_incluido, observacoes: o.observacoes, dados: o.dados });
  const [passo, setPasso] = useState<"medidas" | "conferencia">(o.valor > 0 ? "conferencia" : "medidas");
  const [planta, setPlanta] = useState(plantaSalva);
  const [salvo, setSalvo] = useState<"sim" | "nao" | "erro">("sim");
  const [erroSalvar, setErroSalvar] = useState("");
  const [enviando, setEnviando] = useState(false);
  const { ocupado, aviso, rodar } = usarAcao();

  // Salvamento automático: guarda o último estado e manda um pedido por vez.
  const atual = useRef(d), revisao = useRef(o.revisao), gravado = useRef(d), fila = useRef<Promise<boolean>>(Promise.resolve(true));
  const salvar = () => (fila.current = fila.current.then(async () => {
    const envio = atual.current;
    if (envio === gravado.current) return true;
    try {
      const r = await salvarRascunho(o.id, revisao.current, envio);
      if (!r.ok) { setErroSalvar(r.erro); setSalvo("erro"); return false; }
      revisao.current = r.dados;
      gravado.current = envio;
      if (atual.current === envio) setSalvo("sim");
      return true;
    } catch {
      setErroSalvar("Sem conexão. O sistema tenta salvar de novo na próxima mudança."); setSalvo("erro");
      return false;
    }
  }));
  useEffect(() => {
    atual.current = d;
    if (d === gravado.current) return;
    setSalvo("nao");
    const t = setTimeout(salvar, 600);
    return () => clearTimeout(t);
  }, [d]);
  useEffect(() => {
    const avisar = (e: BeforeUnloadEvent) => { if (atual.current !== gravado.current) e.preventDefault(); };
    addEventListener("beforeunload", avisar);
    return () => { removeEventListener("beforeunload", avisar); void salvar(); };
  }, []);

  const r = useMemo(() => calcular(d.dados, d.margem, d.sinal), [d.dados, d.margem, d.sinal]);
  const mudarDados = (p: Partial<Dados>) => setD((x) => ({ ...x, dados: { ...x.dados, ...p } }));
  const mudarEtapa = (id: string, p: Partial<Etapa>) => setD((x) => ({ ...x, dados: { ...x.dados, etapas: trocar(x.dados.etapas, id, p) } }));
  const itens = d.dados.etapas.flatMap((e) => e.itens);
  const exemplos = [...new Set(itens.filter((i) => !i.conferido).map((i) => i.nome))];
  const temCorte = r.etapas.some((e) => e.insumos.some((i) => i.cortes.length));
  const semPecas = itens.filter((i) => i.base !== "pecas" && i.insumos.some((x) => x.por && x.por !== "quantidade")).map((i) => i.nome);
  const zerados = d.dados.etapas.flatMap((e, n) => e.itens.filter((_, k) => r.etapas[n].itens[k].quantidade === 0).map((i) => i.nome));

  function atualizarDoCadastro() {
    mudarDados({ etapas: d.dados.etapas.map((e) => ({ ...e, itens: e.itens.map((i) => {
      const s = cadastros.servicos.find((x) => x.id === i.servicoId);
      return s ? { ...i, ...copiarServico(s, cadastros) } : i;
    }) })) });
  }

  return (
    <>
      <div className="topo">
        <div><h1>{obra.nome}</h1><p>{cliente.nome}{o.tipo === "aditivo" ? ` · aditivo ${o.numero}` : ""}{o.versao > 1 ? ` · versão ${o.versao}` : ""} · <span role="status">{salvo === "sim" ? "tudo salvo" : salvo === "nao" ? "salvando…" : "não salvou"}</span></p></div>
        <div className="num"><h2>{reais(r.valor)}</h2><p>{dias(r.diasTrabalho)} de trabalho{r.diasEspera > 0 && ` + ${r.diasEspera} de espera`}</p></div>
      </div>
      {salvo === "erro" && <p className="aviso erro" role="alert" style={{ marginBottom: "1rem" }}>{erroSalvar}</p>}
      <ol className="passos">
        {o.tipo === "original" && <><li><span>1. Cliente e obra</span></li><li><span>2. Modelo</span></li></>}
        <li><button aria-current={passo === "medidas" ? "step" : undefined} onClick={() => setPasso("medidas")}>3. Medidas</button></li>
        <li><button aria-current={passo === "conferencia" ? "step" : undefined} onClick={() => setPasso("conferencia")}>4. Conferência</button></li>
      </ol>

      {passo === "medidas" ? (
        <div className={planta ? "com-planta" : ""}>
          <div className="pilha">
            {!planta && <div className="painel entre"><span>Anexe a planta para consultar ao lado das medidas.</span><Arquivo rotulo="Anexar planta" aceita={PLANTA} enviado={anexar} /></div>}
            <Medidas dados={d.dados} mudar={mudarDados} r={r} />
            <div><button className="botao forte" onClick={() => { setPasso("conferencia"); scrollTo(0, 0); }}>Continuar para a conferência</button></div>
          </div>
          {planta && <Planta planta={planta} trocar={anexar} />}
        </div>
      ) : (
        <div className="pilha">
          {exemplos.length > 0 && <div className="aviso"><b>Estes serviços usam números de exemplo:</b> {exemplos.join(", ")}. Abra Cadastros, confira diárias, consumo e rendimento, salve, e depois clique em “Atualizar com o cadastro”.</div>}
          {zerados.length > 0 && <div className="aviso"><b>Sem quantidade:</b> {zerados.join(", ")}. Eles ficam fora do orçamento.</div>}
          {semPecas.length > 0 && <div className="aviso"><b>Faltam peças:</b> {semPecas.join(", ")}. Em “Medida usada”, escolha “peças (serralheria)”, senão as barras e ferragens ficam fora da lista de insumos.</div>}
          <Lucro dados={d.dados} r={r} margem={d.margem} mudar={(margem) => setD((x) => ({ ...x, margem }))} />
          {d.dados.etapas.map((e, n) => (
            <EtapaEditor key={e.id} etapa={e} r={r.etapas[n]} n={n} total={d.dados.etapas.length} cadastros={cadastros}
              mudar={(p) => mudarEtapa(e.id, p)}
              mover={(para) => mudarDados({ etapas: mover(d.dados.etapas, n, para) })}
              excluir={() => mudarDados({ etapas: d.dados.etapas.filter((x) => x.id !== e.id) })} />
          ))}
          <div className="linha">
            <button className="botao" onClick={() => mudarDados({ etapas: [...d.dados.etapas, novaEtapa({ nome: "Nova etapa" }, cadastros)] })}>Adicionar etapa</button>
            <div style={{ width: "19rem" }}><select aria-label="Trazer etapa de um modelo" value="" onChange={(x) => { const [m, i] = x.target.value.split(":").map(Number); mudarDados({ etapas: [...d.dados.etapas, novaEtapa(modelos[m].etapas[i], cadastros)] }); }}>
              <option value="">Trazer etapa de um modelo…</option>{modelos.map((m, k) => <optgroup key={m.id} label={m.nome}>{m.etapas.map((e, i) => <option key={i} value={`${k}:${i}`}>{e.nome}</option>)}</optgroup>)}
            </select></div>
            <button className="botao" onClick={atualizarDoCadastro}>Atualizar com o cadastro</button>
          </div>
          <Equipe grupos={planoEquipe(d.dados, r)} />
          <div className="duas">
            <section className="painel"><h2>Condições</h2>
              <div className="form">
                <div className="grade">
                  <Campo rotulo="Sinal" dica={reais(r.sinal)}><Numero valor={d.sinal} mudar={(v) => setD({ ...d, sinal: Math.min(100, v ?? 0) })} sufixo="%" /></Campo>
                  <Campo rotulo="Validade"><Numero inteiro valor={d.validade_dias} mudar={(v) => setD({ ...d, validade_dias: v ?? 0 })} sufixo="dias" /></Campo>
                </div>
                <Campo rotulo="O que não está incluído"><textarea value={d.nao_incluido} onChange={(e) => setD({ ...d, nao_incluido: e.target.value })} /></Campo>
                <Campo rotulo="Observações para o cliente"><textarea value={d.observacoes} onChange={(e) => setD({ ...d, observacoes: e.target.value })} /></Campo>
              </div>
            </section>
            <section className="painel"><h2>Parcelas</h2><TabelaParcelas r={r} />
              {r.insumos.length > 0 && <p className="fraco" style={{ marginTop: ".8rem" }}>
                {r.custoInsumos > 0 ? `Gasto estimado do cliente com insumos: ${reais(r.custoInsumos)}` : "Sem estimativa de gasto com insumos"}
                {r.insumosSemPreco > 0 && ` (${r.insumosSemPreco} sem preço no cadastro)`}. Não entra no valor cobrado.</p>}
            </section>
          </div>
          {aviso}
          <div className="entre">
            <div className="linha">
              <button className="botao forte" disabled={ocupado || r.valor <= 0} onClick={() => setEnviando(true)}>Enviar por WhatsApp</button>
              <button className="botao" disabled={ocupado} onClick={() => previa("orcamento")}>Ver orçamento em PDF</button>
              <button className="botao" disabled={ocupado} onClick={() => previa("insumos")}>Ver lista de insumos em PDF</button>
              {temCorte && <button className="botao" disabled={ocupado} onClick={() => previa("corte")}>Ver lista de corte em PDF</button>}
            </div>
            <button className="link perigo" onClick={() => confirm("Excluir este rascunho? Não dá para desfazer.") && rodar(() => excluirRascunho(o.id), () => { gravado.current = atual.current; router.push(o.tipo === "aditivo" ? `/obras/${obra.id}` : "/orcamentos"); })}>Excluir rascunho</button>
          </div>
        </div>
      )}
      {enviando && (
        <Janela titulo="Enviar orçamento" fechar={() => setEnviando(false)}>
          <p>O orçamento de <b>{reais(r.valor)}</b> para <b>{cliente.nome}</b> fica travado depois do envio. Para mudar algo, você cria uma nova versão.</p>
          <p>O WhatsApp abre com a mensagem pronta e os links dos PDFs. Falta só apertar enviar.</p>
          {exemplos.length > 0 && <p className="aviso erro">Ainda há serviços com números de exemplo: {exemplos.join(", ")}. O valor pode estar errado.</p>}
          {aviso}
          <div><button className="botao forte" disabled={ocupado} onClick={enviar}>{ocupado ? "Gerando os PDFs…" : "Travar e abrir o WhatsApp"}</button></div>
        </Janela>
      )}
    </>
  );

  async function anexar(id: string, mime: string) {
    await rodar(() => salvarObra(obra.id, { nome: obra.nome, endereco: obra.endereco, plantaId: id }), () => setPlanta({ id, mime }));
  }
  async function previa(tipo: string) {
    const aba = window.open("", "_blank");
    if ((await salvar()) && aba) aba.location.href = `/api/pdf/${o.id}/${tipo}`;
    else aba?.close();
  }
  function enviar() {
    return abrirWhatsapp(rodar, async () => ((await salvar()) ? enviarOrcamento(o.id) : { ok: false as const, erro: "O rascunho não salvou, então nada foi enviado." }));
  }
}

function Planta({ planta, trocar }: { planta: { id: string; mime: string }; trocar: (id: string, mime: string) => unknown }) {
  const [zoom, setZoom] = useState(false);
  const url = `/api/arquivo/${planta.id}`;
  return (
    <aside className="planta">
      <header className="entre"><h3>Planta</h3><div className="linha">
        {planta.mime !== "application/pdf" && <button className="botao mini" onClick={() => setZoom(!zoom)}>{zoom ? "Diminuir" : "Aumentar"}</button>}
        <a href={url} target="_blank">Abrir em outra aba</a><Arquivo rotulo="Trocar" aceita={PLANTA} enviado={trocar} /></div></header>
      {planta.mime === "application/pdf" ? <iframe src={url} title="Planta da obra" /> : <div className="imagem"><img src={url} alt="Planta da obra" className={zoom ? "zoom" : ""} /></div>}
    </aside>
  );
}

const novoAmbiente = (peDireito: number): Ambiente => ({ id: crypto.randomUUID(), nome: "", comprimento: 0, largura: 0, peDireito, compartilhada: 0, aberturas: [] });

function Medidas({ dados, mudar, r }: { dados: Dados; mudar: (p: Partial<Dados>) => void; r: Resultado }) {
  const m = dados.medidas;
  const set = (p: Partial<Dados["medidas"]>) => mudar({ medidas: { ...m, ...p } });
  const amb = (id: string, p: Partial<Ambiente>) => set({ ambientes: trocar(m.ambientes, id, p) });
  const digitados = dados.etapas.flatMap((e) => e.itens.filter((i) => i.base === "digitada").map((i) => ({ e, i })));
  return (
    <>
      <section className="painel form">
        <div className="linha" role="radiogroup" aria-label="Como lançar as medidas">
          <label className="marcar"><input type="radio" name="modo" checked={m.modo === "ambientes"} onChange={() => set({ modo: "ambientes" })} />Medir cada ambiente</label>
          <label className="marcar"><input type="radio" name="modo" checked={m.modo === "area"} onChange={() => set({ modo: "area" })} />Digitar a área direto</label>
        </div>
        {m.modo === "area" ? (
          <div className="grade">
            {([["piso", "Piso", "m²"], ["parede", "Parede a levantar", "m²"], ["revestimento", "Parede a revestir", "m²"], ["perimetro", "Perímetro", "m"]] as const).map(([k, t, u]) => (
              <Campo key={k} rotulo={t}><Numero valor={m.direta[k]} mudar={(v) => set({ direta: { ...m.direta, [k]: v ?? 0 } })} sufixo={u} /></Campo>))}
          </div>
        ) : (
          <>
            {m.ambientes.map((a) => {
              const t = medirAmbiente(a);
              return (
                <div key={a.id} className="ambiente form">
                  <div className="grade">
                    <Campo rotulo="Ambiente"><input value={a.nome} placeholder="Sala" onChange={(e) => amb(a.id, { nome: e.target.value })} /></Campo>
                    <Campo rotulo="Comprimento"><Numero valor={a.comprimento} mudar={(v) => amb(a.id, { comprimento: v ?? 0 })} sufixo="m" /></Campo>
                    <Campo rotulo="Largura"><Numero valor={a.largura} mudar={(v) => amb(a.id, { largura: v ?? 0 })} sufixo="m" /></Campo>
                    <Campo rotulo="Pé-direito"><Numero valor={a.peDireito} mudar={(v) => amb(a.id, { peDireito: v ?? 0 })} sufixo="m" /></Campo>
                  </div>
                  {m.ambientes[0].id !== a.id && <div style={{ maxWidth: "24rem" }}><Campo rotulo="Parede já contada em outro ambiente" dica="Metros de parede divididos com um ambiente já lançado, para não levantar duas vezes."><Numero valor={a.compartilhada} mudar={(v) => amb(a.id, { compartilhada: v ?? 0 })} sufixo="m" /></Campo></div>}
                  {a.aberturas.map((x, i) => {
                    const ab = (p: Partial<typeof x>) => amb(a.id, { aberturas: a.aberturas.map((y, k) => (k === i ? { ...y, ...p } : y)) });
                    return (
                      <div className="abertura" key={i}>
                        <Campo rotulo="Abertura"><select value={x.tipo} onChange={(e) => ab({ tipo: e.target.value as "porta" })}><option value="porta">Porta</option><option value="janela">Janela</option></select></Campo>
                        <Campo rotulo="Largura"><Numero valor={x.largura} mudar={(v) => ab({ largura: v ?? 0 })} /></Campo>
                        <Campo rotulo="Altura"><Numero valor={x.altura} mudar={(v) => ab({ altura: v ?? 0 })} /></Campo>
                        <Campo rotulo="Quantas"><Numero inteiro valor={x.quantidade} mudar={(v) => ab({ quantidade: v ?? 0 })} /></Campo>
                        <Marcar valor={x.repetida} mudar={(v) => ab({ repetida: v })}>Já lançada no outro lado</Marcar>
                        <button className="link perigo" onClick={() => amb(a.id, { aberturas: a.aberturas.filter((_, k) => k !== i) })}>Tirar</button>
                      </div>
                    );
                  })}
                  <div className="entre">
                    <div className="linha">
                      <button className="botao mini" onClick={() => amb(a.id, { aberturas: [...a.aberturas, { tipo: "porta", largura: 0.8, altura: 2.1, quantidade: 1, repetida: false }] })}>Adicionar porta</button>
                      <button className="botao mini" onClick={() => amb(a.id, { aberturas: [...a.aberturas, { tipo: "janela", largura: 1.2, altura: 1, quantidade: 1, repetida: false }] })}>Adicionar janela</button>
                      <button className="link perigo" onClick={() => set({ ambientes: m.ambientes.filter((x) => x.id !== a.id) })}>Excluir ambiente</button>
                    </div>
                    <span>Piso <b>{numero(t.piso)} m²</b> · parede <b>{numero(t.parede)} m²</b></span>
                  </div>
                </div>
              );
            })}
            <div><button className="botao" onClick={() => set({ ambientes: [...m.ambientes, novoAmbiente(m.ambientes.at(-1)?.peDireito ?? 2.8)] })}>Adicionar ambiente</button></div>
          </>
        )}
      </section>
      <section className="numeros">
        <div><strong>{numero(r.totais.piso)} m²</strong><span>piso</span></div>
        <div><strong>{numero(r.totais.parede)} m²</strong><span>parede a levantar</span></div>
        <div><strong>{numero(r.totais.revestimento)} m²</strong><span>parede a revestir</span></div>
      </section>
      {dados.etapas.flatMap((e) => e.itens.filter((i) => i.base === "pecas").map((i) => (
        <Pecas key={i.id} item={i} etapa={e.nome} mudar={(pecas) => mudar({ etapas: trocar(dados.etapas, e.id, { itens: trocar(e.itens, i.id, { pecas }) }) })} />)))}
      {digitados.length > 0 && (
        <section className="painel"><h2>Quantidades digitadas por etapa</h2>
          <div className="grade">{digitados.map(({ e, i }) => (
            <Campo key={i.id} rotulo={i.nome} dica={e.nome}><Numero valor={i.quantidadeDigitada} sufixo={i.unidade}
              mudar={(v) => mudar({ etapas: trocar(dados.etapas, e.id, { itens: trocar(e.itens, i.id, { quantidadeDigitada: v ?? 0 }) }) })} /></Campo>))}
          </div>
        </section>
      )}
    </>
  );
}

function Pecas({ item, etapa, mudar }: { item: Item; etapa: string; mudar: (p: Peca[]) => void }) {
  const pecas = item.pecas ?? [];
  const vaos = item.insumos.filter((x) => x.por === "vertical");
  return (
    <section className="painel form">
      <div className="entre"><div><h2>{item.nome}</h2><span className="fraco">{etapa}</span></div>
        <button className="botao mini" onClick={() => mudar([...pecas, { id: crypto.randomUUID(), nome: item.nome, largura: 0, altura: 0, quantidade: 1 }])}>Adicionar peça</button></div>
      {pecas.map((p) => {
        const set = (x: Partial<Peca>) => mudar(trocar(pecas, p.id, x));
        const barras = p.largura > 0 ? vaos.map((v) => `${barrasNoVao(p.largura, v.consumo)} barras em pé de ${v.nome}`) : [];
        return (
          <div key={p.id}>
            <div className="peca">
              <Campo rotulo="Peça"><input value={p.nome} placeholder="Portão da garagem" onChange={(e) => set({ nome: e.target.value })} /></Campo>
              <Campo rotulo="Largura"><Numero valor={p.largura} mudar={(v) => set({ largura: v ?? 0 })} sufixo="m" /></Campo>
              <Campo rotulo="Altura"><Numero valor={p.altura} mudar={(v) => set({ altura: v ?? 0 })} sufixo="m" /></Campo>
              <Campo rotulo="Quantas"><Numero inteiro valor={p.quantidade} mudar={(v) => set({ quantidade: v ?? 0 })} /></Campo>
              <button className="link perigo" onClick={() => mudar(pecas.filter((x) => x.id !== p.id))}>Tirar</button>
            </div>
            {barras.length > 0 && <span className="fraco">{barras.join(", ")}</span>}
          </div>
        );
      })}
    </section>
  );
}

/** Campo calculado que aceita correção à mão e sabe voltar. */
function Ajuste({ calculado, ajuste, mudar, dinheiro, inteiro, rotulo, sufixo }: {
  calculado: number; ajuste: number | null; mudar: (v: number | null) => void; dinheiro?: boolean; inteiro?: boolean; rotulo: string; sufixo?: string;
}) {
  const ajustado = ajuste !== null;
  return (
    <div className={ajustado ? "ajustado" : ""}>
      <Numero vazio valor={ajuste ?? calculado} dinheiro={dinheiro} inteiro={inteiro} rotulo={rotulo} sufixo={sufixo} mudar={(v) => mudar(v === calculado ? null : v)} />
      {ajustado && <button className="link voltar" onClick={() => mudar(null)}>Voltar para {dinheiro ? reais(calculado) : numero(calculado)}</button>}
    </div>
  );
}

function EtapaEditor({ etapa: e, r, n, total, cadastros, mudar, mover, excluir }: {
  etapa: Etapa; r: Resultado["etapas"][number]; n: number; total: number; cadastros: Cadastros;
  mudar: (p: Partial<Etapa>) => void; mover: (para: number) => void; excluir: () => void;
}) {
  const insumos = r.insumos.filter((i) => i.necessario > 0 || e.ajusteInsumos[i.insumoId] !== undefined);
  const item = (id: string, p: Partial<Item>) => mudar({ itens: trocar(e.itens, id, p) });
  return (
    <section className="painel etapa">
      <header>
        <input className="nome" aria-label="Nome da etapa" value={e.nome} onChange={(x) => mudar({ nome: x.target.value })} />
        <div className="linha">
          <button className="botao mini" disabled={n === 0} onClick={() => mover(n - 1)}>Subir</button>
          <button className="botao mini" disabled={n === total - 1} onClick={() => mover(n + 1)}>Descer</button>
          <button className="link perigo" onClick={() => (e.itens.length === 0 || confirm(`Excluir a etapa “${e.nome}” e os serviços dela?`)) && excluir()}>Excluir etapa</button>
        </div>
      </header>
      {e.itens.length > 0 && <div className="rolar"><table>
        <thead><tr><th>Serviço</th><th>Medida usada</th><th>Quantidade</th><th>Dias</th><th>Equipe, por dia</th><th>Você paga</th><th /></tr></thead>
        <tbody>{e.itens.map((i, k) => {
          const c = r.itens[k];
          return (
            <tr key={i.id}>
              <td><b>{i.nome}</b>{!i.conferido && <><br /><span className="etiqueta laranja">números de exemplo</span></>}<div className="fraco">{numero(i.rendimento)} {i.unidade} por dia</div></td>
              <td>
                <select aria-label="Medida usada" value={i.base} onChange={(x) => item(i.id, { base: x.target.value as Base, ajusteQuantidade: null })}>{Object.entries(BASES).map(([b, t]) => <option key={b} value={b}>{t}</option>)}</select>
                {i.base === "pecas" && <span className="fraco">Peças lançadas em Medidas: {(i.pecas ?? []).reduce((s, p) => s + p.quantidade, 0)}</span>}
                {i.base !== "digitada" && i.base !== "pecas" && <span className="sufixo" style={{ marginTop: 4 }}><span>vezes</span><Numero valor={i.fator} mudar={(v) => item(i.id, { fator: v ?? 0 })} rotulo="Multiplicar a medida por" /></span>}
              </td>
              <td>{i.base === "digitada"
                ? <Numero valor={i.quantidadeDigitada} mudar={(v) => item(i.id, { quantidadeDigitada: v ?? 0, ajusteQuantidade: null })} sufixo={i.unidade} rotulo={`Quantidade de ${i.nome}`} />
                : <Ajuste calculado={c.quantidadeCalculada} ajuste={i.ajusteQuantidade} mudar={(v) => item(i.id, { ajusteQuantidade: v })} sufixo={i.unidade} rotulo={`Quantidade de ${i.nome}`} />}</td>
              <td><Ajuste inteiro calculado={c.diasCalculados} ajuste={i.ajusteDias} mudar={(v) => item(i.id, { ajusteDias: v })} rotulo={`Dias de ${i.nome}`} /></td>
              <td>{i.equipe.map((q) => <div key={q.funcaoId}>{q.pessoas} {q.nome} <span className="fraco">× {reais(q.diaria)}</span></div>)}<b>{reais(c.equipeDia)}</b></td>
              <td><Ajuste dinheiro calculado={c.valorCalculado} ajuste={i.ajusteValor} mudar={(v) => item(i.id, { ajusteValor: v })} rotulo={`Você paga por ${i.nome}`} />{c.dias > 0 && i.ajusteValor === null && <span className="fraco" style={{ whiteSpace: "normal" }}>{dias(c.dias)} × {reais(c.equipeDia)}</span>}</td>
              <td><button className="link perigo" onClick={() => mudar({ itens: e.itens.filter((x) => x.id !== i.id) })}>Tirar</button></td>
            </tr>
          );
        })}</tbody>
      </table></div>}
      <div style={{ maxWidth: "22rem", marginTop: ".8rem" }}>
        <select aria-label="Adicionar serviço" value="" onChange={(x) => { const s = cadastros.servicos.find((y) => y.id === Number(x.target.value)); if (s) mudar({ itens: [...e.itens, novoItem(s, cadastros)] }); }}>
          <option value="">Adicionar serviço…</option>{cadastros.servicos.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
        </select>
      </div>
      <div className="resultado">
        <Campo rotulo="Dias da etapa"><Ajuste inteiro calculado={r.diasCalculados} ajuste={e.ajusteDias} mudar={(v) => mudar({ ajusteDias: v })} rotulo="Dias da etapa" />{e.ajusteDias !== null && <small>Muda só o prazo. Para mudar o preço, mude os dias de cada serviço.</small>}</Campo>
        <Campo rotulo="Espera depois (cura)"><Numero inteiro valor={e.espera} mudar={(v) => mudar({ espera: v ?? 0 })} sufixo="dias" /></Campo>
        <div>{n > 0 && <Marcar valor={e.paralela} mudar={(v) => mudar({ paralela: v })}>Junto com a etapa anterior</Marcar>}<span className="fraco">{pessoas(r.pessoas)} na obra</span></div>
        <Campo rotulo="Preço para o cliente" dica={r.valor > 0 && `equipe ${reais(r.maoDeObra)} ${r.valor < r.maoDeObra ? "− prejuízo" : "+ seu lucro"} ${reais(Math.abs(r.valor - r.maoDeObra))}`}><Ajuste dinheiro calculado={r.valorCalculado} ajuste={e.ajusteValor} mudar={(v) => mudar({ ajusteValor: v })} rotulo="Preço da etapa para o cliente" /></Campo>
      </div>
      {insumos.length > 0 && (
        <details style={{ marginTop: ".9rem" }}><summary>Insumos desta etapa ({insumos.length})</summary>
          <div className="rolar"><table><thead><tr><th>Insumo</th><th className="num">Precisa</th><th>Comprar</th><th className="num">Total</th></tr></thead>
            <tbody>{insumos.map((i) => (
              <tr key={i.insumoId}><td>{i.nome}</td><td className="num">{numero(i.necessario)} {i.unidade}</td>
                <td style={{ width: "14rem" }}><Ajuste inteiro calculado={i.embalagensCalculadas} ajuste={e.ajusteInsumos[i.insumoId] ?? null} rotulo={`Embalagens de ${i.nome}`} sufixo={`× ${/\d/.test(i.embalagemNome) ? i.embalagemNome : `${numero(i.embalagemQtd)} ${i.unidade}`}`}
                  mudar={(v) => { const { [i.insumoId]: _, ...resto } = e.ajusteInsumos; mudar({ ajusteInsumos: v === null ? resto : { ...resto, [i.insumoId]: v } }); }} /></td>
                <td className="num">{numero(i.quantidade)} {i.unidade}</td></tr>))}
            </tbody></table></div>
        </details>
      )}
    </section>
  );
}

export function TabelaParcelas({ r }: { r: Resultado }) {
  return (
    <table><tbody>
      {r.sinal > 0 && <tr><td>Sinal, para começar</td><td className="num">{reais(r.sinal)}</td></tr>}
      {r.etapas.filter((e) => e.parcela > 0).map((e) => <tr key={e.id}><td>{e.nome}</td><td className="num">{reais(e.parcela)}</td></tr>)}
      <tr><td><b>Total</b></td><td className="num"><b>{reais(r.valor)}</b></td></tr>
    </tbody></table>
  );
}

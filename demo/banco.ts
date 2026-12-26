// Faz o papel do servidor na demonstração: as mesmas consultas e ações, com os dados na memória da página.
import { calcular, temTrabalho, type Dados } from "../src/lib/calculo.ts";
import type { Cliente, Empresa, EtapaObra, Funcao, Insumo, Modelo, Obra, Orcamento, Parcela, Servico, StatusOrcamento } from "../src/lib/consultas.ts";
import { novaEtapa } from "../src/lib/copia.ts";
import { diferenca, hoje, programar, somarDias } from "../src/lib/cronograma.ts";
import { ErroUso } from "../src/lib/erro.ts";
import { clienteZ, empresaZ, funcaoZ, insumoZ, modeloZ, rascunhoZ, servicoZ } from "../src/lib/esquemas.ts";
import { data, linkWhatsapp, reais } from "../src/lib/formato.ts";
import { gerarPdf, TITULOS, type Tipo } from "../src/lib/pdf.ts";
import cadastros from "./cadastros.json";

type Linha = Omit<EtapaObra, "inicio" | "fim" | "aditivo"> & { obra_id: number };
type P = Omit<Parcela, "pago"> & { obra_id: number; orcamento_id: number };
type Banco = {
  n: number; empresa: Empresa; clientes: Cliente[]; funcoes: Funcao[]; insumos: Insumo[]; servicos: Servico[]; modelos: Modelo[];
  obras: Obra[]; orcamentos: Orcamento[]; etapas: Linha[]; parcelas: P[]; arquivos: Record<string, { mime: string; url: string }>; docs: Record<string, { html: string; nome: string }>;
};
export let b: Banco;
const copia = <T,>(x: T): T => structuredClone(x);
const id = () => ++b.n;
const achar = <T extends { id: number }>(xs: T[], i: number, oque: string) => {
  const x = xs.find((y) => y.id === i);
  if (!x) throw new ErroUso(`${oque}: não encontrei. Recarregue a página.`);
  return x;
};

const CHAVE = "ergue-demo-2";
const ouvintes = new Set<() => void>();
export const aoMudar = (f: () => void) => void ouvintes.add(f);
function guardar() { try { sessionStorage.setItem(CHAVE, JSON.stringify(b)); } catch { /* sem espaço ou bloqueado: segue só na memória */ } }
export function refresh() { guardar(); ouvintes.forEach((f) => f()); }

async function acao<T>(fn: () => T | Promise<T>) {
  const antes = copia(b);
  try {
    return { ok: true as const, dados: await fn() };
  } catch (e: any) {
    b = antes;
    if (e instanceof ErroUso) return { ok: false as const, erro: e.message };
    if (e?.issues) return { ok: false as const, erro: /[.!]$/.test(e.issues[0].message) ? e.issues[0].message : `Confira o campo ${e.issues[0].path.join(" › ")}.` };
    console.error(e);
    return { ok: false as const, erro: "Não deu certo agora. Tente de novo." };
  }
}

/* ---------- consultas ---------- */
export const lerEmpresa = async () => copia(b.empresa);
export const calendario = (e: Empresa) => ({ sabado: e.sabado, feriados: e.feriados });
const porNome = <T extends { nome: string }>(xs: T[]) => copia(xs).sort((x, y) => x.nome.localeCompare(y.nome, "pt-BR"));
export const listarClientes = async () => porNome(b.clientes);
export const listarFuncoes = async () => porNome(b.funcoes);
export const listarInsumos = async () => porNome(b.insumos);
export const listarServicos = async () => porNome(b.servicos);
export const listarModelos = async () => copia(b.modelos);
export const lerCadastros = async () => ({ funcoes: porNome(b.funcoes), insumos: porNome(b.insumos), servicos: porNome(b.servicos) });
export const vencer = async () => { for (const o of b.orcamentos) if (o.status === "enviado" && o.validade! < hoje()) o.status = "vencido"; };
export async function lerOrcamento(i: number) {
  await vencer();
  const orcamento = b.orcamentos.find((o) => o.id === i);
  if (!orcamento) return null;
  const obra = achar(b.obras, orcamento.obra_id, "Obra");
  return copia({ orcamento, obra, cliente: achar(b.clientes, obra.cliente_id, "Cliente") });
}
export async function listarOrcamentos() {
  await vencer();
  return b.orcamentos.filter((o) => !b.orcamentos.some((x) => irmao(x, o) && x.versao > o.versao)).map((o) => {
    const obra = achar(b.obras, o.obra_id, "Obra");
    return { ...copia(o), obra: obra.nome, cliente: achar(b.clientes, obra.cliente_id, "Cliente").nome };
  }).sort((x, y) => y.id - x.id);
}
export const listarVersoes = async (obra: number) =>
  copia(b.orcamentos.filter((o) => o.obra_id === obra)).sort((x, y) => y.tipo.localeCompare(x.tipo) || x.numero - y.numero || x.versao - y.versao);
const irmao = (x: Orcamento, o: Orcamento) => x.obra_id === o.obra_id && x.tipo === o.tipo && x.numero === o.numero;
export async function lerObra(i: number) {
  const obra = b.obras.find((o) => o.id === i);
  if (!obra) return null;
  const linhas = copia(b.etapas.filter((e) => e.obra_id === i)).sort((x, y) => x.ordem - y.ordem);
  const datas = obra.inicio ? programar(linhas.map((e) => ({ ...e, iniciadaEm: e.iniciada_em, concluidaEm: e.concluida_em })), obra.inicio, calendario(b.empresa), hoje()) : [];
  const etapas: EtapaObra[] = linhas.map((e, k) => ({ ...e, aditivo: b.orcamentos.find((o) => o.id === e.orcamento_id)?.tipo === "aditivo", ...datas[k] }));
  const parcelas = copia(b.parcelas.filter((p) => p.obra_id === i)).map((p) => ({ ...p, pago: p.pagamentos.reduce((s, g) => s + g.valor, 0) }));
  const ultimo = (ds: (string | null)[]) => ds.reduce<string>((m, d) => (d && d > m ? d : m), "");
  const fim = ultimo(etapas.map((e) => e.fim)), previsto = ultimo(etapas.map((e) => e.previsto_fim));
  return { obra: copia(obra), cliente: copia(achar(b.clientes, obra.cliente_id, "Cliente")), empresa: copia(b.empresa), etapas, parcelas, versoes: await listarVersoes(i), fim, atraso: fim && previsto ? Math.max(0, diferenca(previsto, fim)) : 0 };
}
export async function listarObras() {
  const r = [];
  for (const { id: i } of b.obras.filter((o) => o.status !== "orcamento").sort((x, y) => x.status.localeCompare(y.status) || y.id - x.id)) {
    const o = (await lerObra(i))!;
    const soma = (ps: typeof o.parcelas) => ps.reduce((s, p) => s + p.valor - p.pago, 0);
    r.push({
      id: i, nome: o.obra.nome, status: o.obra.status, cliente: o.cliente.nome, fim: o.fim, atraso: o.atraso,
      atual: (o.etapas.find((e) => e.iniciada_em && !e.concluida_em) ?? o.etapas.find((e) => !e.concluida_em))?.nome ?? "Todas concluídas",
      feitas: o.etapas.filter((e) => e.concluida_em).length, total: o.etapas.length, cobrar: soma(o.parcelas.filter((p) => p.vencimento)), saldo: soma(o.parcelas),
    });
  }
  return r;
}
/** Responde às duas buscas de arquivo que as telas e os PDFs fazem direto. */
export const q = async (_: string, [i]: any[]) => {
  const a = b.arquivos[i];
  return a ? [{ id: i, mime: a.mime, conteudo: { toString: () => a.url.split(",")[1] } }] : [];
};
export const arquivoUrl = (i: string) => b.arquivos[i]?.url ?? "";
export function novoArquivo(mime: string, url: string) { const i = crypto.randomUUID(); b.arquivos[i] = { mime, url }; guardar(); return i; }

/* ---------- conta ---------- */
export const exigirLogin = async () => 1;
export const usuarioAtual = exigirLogin;
export const sair = async () => { location.hash = "inicio"; };
export const entrar = async () => null;
export const trocarSenha = async (..._: string[]) => ({ ok: false as const, erro: "A demonstração não tem login, então não há senha para trocar." });

/* ---------- cadastros ---------- */
function gravar<T extends { id: number }>(xs: T[], d: any): number {
  if (d.id) { Object.assign(achar(xs, d.id, "Cadastro"), d); return d.id; }
  const novo = { ...d, id: id() };
  xs.push(novo);
  return novo.id;
}
const salvar = (fn: () => number) => acao(() => { const r = fn(); refresh(); return r; });
export const salvarCliente = async (d: unknown) => salvar(() => gravar(b.clientes, clienteZ.parse(d)));
export const salvarFuncao = async (d: unknown) => salvar(() => gravar(b.funcoes, { ...funcaoZ.parse(d), conferido: true }));
export const salvarInsumo = async (d: unknown) => salvar(() => gravar(b.insumos, insumoZ.parse(d)));
export const salvarModelo = async (d: unknown) => salvar(() => gravar(b.modelos, modeloZ.parse(d)));
export const salvarServico = async (d: unknown) => salvar(() => gravar(b.servicos, { ...servicoZ.parse(d), conferido: true }));
export const excluir = async (tipo: "funcao" | "insumo" | "servico" | "modelo", i: number) => acao(() => {
  const usos = tipo === "funcao" ? b.servicos.filter((s) => s.equipe.some((e) => e.id === i)) : tipo === "insumo" ? b.servicos.filter((s) => s.insumos.some((e) => e.id === i))
    : tipo === "servico" ? b.modelos.filter((m) => m.etapas.some((e) => e.servicos.some((s) => s.servicoId === i))) : [];
  if (usos.length) throw new ErroUso(`Não dá para excluir: está em uso em ${usos.map((u) => u.nome).join(", ")}. Tire de lá primeiro.`);
  const k = ({ funcao: "funcoes", insumo: "insumos", servico: "servicos", modelo: "modelos" } as const)[tipo];
  (b as any)[k] = (b[k] as any[]).filter((x) => x.id !== i);
  refresh();
});
export const excluirCliente = async (i: number) => acao(() => {
  const obras = b.obras.filter((o) => o.cliente_id === i).map((o) => o.id);
  for (const k of ["orcamentos", "etapas", "parcelas"] as const) (b as any)[k] = (b[k] as any[]).filter((x) => !obras.includes(x.obra_id));
  b.obras = b.obras.filter((o) => o.cliente_id !== i);
  b.clientes = b.clientes.filter((c) => c.id !== i);
  refresh();
});
export const salvarEmpresa = async (d: unknown) => acao(() => { b.empresa = empresaZ.parse(d) as Empresa; refresh(); });

/* ---------- orçamentos ---------- */
const semMedidas = (): Dados["medidas"] => ({ modo: "ambientes", ambientes: [], direta: { piso: 0, parede: 0, revestimento: 0, perimetro: 0 } });
function inserir(v: Partial<Orcamento> & { obra_id: number; dados: Dados }) {
  const e = b.empresa;
  const o: Orcamento = {
    tipo: "original", numero: 1, versao: 1, margem: e.margem, sinal: e.sinal, validade_dias: e.validade_dias, nao_incluido: e.nao_incluido, observacoes: "", ...copia(v),
    id: id(), status: "rascunho", validade: null, enviado_em: null, aprovado_em: null, revisao: 0, valor: 0,
  };
  o.valor = calcular(o.dados, o.margem, o.sinal).valor;
  b.orcamentos.push(o);
  return o.id;
}
export const criarOrcamento = async (d: any) => acao(() => {
  if (!d.obra.trim()) throw new ErroUso("Dê um nome para a obra.");
  const obra: Obra = { id: id(), cliente_id: achar(b.clientes, d.clienteId, "Cliente").id, nome: d.obra.trim(), endereco: d.endereco, planta_id: d.plantaId, status: "orcamento", inicio: null };
  b.obras.push(obra);
  const r = inserir({ obra_id: obra.id, dados: { medidas: semMedidas(), etapas: achar(b.modelos, d.modeloId, "Modelo").etapas.map((e) => novaEtapa(e, b)) } });
  refresh();
  return r;
});
export const salvarRascunho = async (i: number, revisao: number, d: unknown) => acao(() => {
  const o = achar(b.orcamentos, i, "Orçamento"), v = rascunhoZ.parse(d);
  if (o.status !== "rascunho" || o.revisao !== revisao) throw new ErroUso("Este orçamento foi mudado em outra janela. Recarregue a página para continuar.");
  Object.assign(o, copia(v), { revisao: revisao + 1, valor: calcular(v.dados, v.margem, v.sinal).valor });
  guardar();
  return o.revisao;
});
async function documento(orc: number, tipo: Tipo, op = {}) {
  const pdf = await gerarPdf(orc, tipo, op);
  const codigo = crypto.randomUUID().slice(0, 8);
  b.docs[codigo] = { html: String(pdf.conteudo), nome: pdf.nome };
  return `https://ergue.exemplo/p/${codigo}`;
}
const ola = (c: Cliente) => `Olá, ${c.nome.split(" ")[0]}! Aqui é da ${b.empresa.nome}.\n\n`;
export const enviarOrcamento = async (i: number) => acao(async () => {
  const { obra, cliente } = (await lerOrcamento(i))!, o = achar(b.orcamentos, i, "Orçamento"), r = calcular(o.dados, o.margem, o.sinal);
  if (r.valor <= 0) throw new ErroUso("O orçamento está com valor zero. Lance as medidas antes de enviar.");
  Object.assign(o, { status: "enviado" as StatusOrcamento, validade: somarDias(hoje(), o.validade_dias), enviado_em: hoje() });
  let t = `${ola(cliente)}Segue o orçamento da obra "${obra.nome}", no valor de ${reais(r.valor)}:\n${await documento(i, "orcamento")}`;
  if (r.insumos.length) t += `\n\nLista de insumos para você cotar:\n${await documento(i, "insumos")}`;
  refresh();
  return linkWhatsapp(cliente.whatsapp, t);
});
export const enviarDocumento = async (i: number, tipo: Tipo) => acao(async () => {
  const { obra, cliente } = (await lerOrcamento(i))!;
  const link = await documento(i, tipo);
  guardar();
  return linkWhatsapp(cliente.whatsapp, `${ola(cliente)}${TITULOS[tipo]} da obra "${obra.nome}":\n${link}`);
});
export const recusar = async (i: number) => acao(() => { achar(b.orcamentos, i, "Orçamento").status = "recusado"; refresh(); });
export const novaVersao = async (i: number) => acao(() => {
  const o = achar(b.orcamentos, i, "Orçamento");
  const todas = b.orcamentos.filter((x) => irmao(x, o)).sort((x, y) => y.versao - x.versao);
  if (todas.some((x) => x.status === "aprovado")) throw new ErroUso("Uma versão deste orçamento já foi aprovada. Faça um aditivo na tela da obra.");
  if (todas[0].status === "rascunho") throw new ErroUso(`A versão ${todas[0].versao} ainda está em rascunho. Continue nela.`);
  const r = inserir({ ...o, versao: todas[0].versao + 1 });
  refresh();
  return r;
});
export const duplicar = async (i: number, clienteId: number, nome: string) => acao(() => {
  const o = achar(b.orcamentos, i, "Orçamento");
  const obra: Obra = { id: id(), cliente_id: clienteId, nome, endereco: "", planta_id: null, status: "orcamento", inicio: null };
  b.obras.push(obra);
  const r = inserir({ ...o, obra_id: obra.id, tipo: "original", numero: 1, versao: 1 });
  refresh();
  return r;
});
export const excluirRascunho = async (i: number) => acao(() => {
  const o = achar(b.orcamentos, i, "Orçamento");
  b.orcamentos = b.orcamentos.filter((x) => x.id !== i);
  if (!b.orcamentos.some((x) => x.obra_id === o.obra_id)) b.obras = b.obras.filter((x) => x.id !== o.obra_id);
  guardar();
});
export const aprovar = async (i: number, inicioCru: string | null) => acao(async () => {
  await vencer();
  const o = achar(b.orcamentos, i, "Orçamento"), obra = achar(b.obras, o.obra_id, "Obra");
  if (o.status !== "enviado") throw new ErroUso(o.status === "vencido" ? "Este orçamento venceu. Faça uma nova versão para aprovar." : "Só dá para aprovar um orçamento enviado.");
  if (b.orcamentos.some((x) => irmao(x, o) && x.status === "aprovado")) throw new ErroUso("Outra versão deste orçamento já foi aprovada.");
  const adt = o.tipo === "aditivo", r = calcular(o.dados, o.margem, o.sinal);
  Object.assign(o, { status: "aprovado", aprovado_em: hoje() });
  Object.assign(obra, { status: "andamento", inicio: adt ? obra.inicio : inicioCru });
  const parcela = (etapa_id: number | null, descricao: string, valor: number, vencimento: string | null) =>
    b.parcelas.push({ id: id(), obra_id: obra.id, orcamento_id: i, etapa_id, descricao, valor, vencimento, cobrada_em: null, pagamentos: [] });
  if (r.sinal) parcela(null, adt ? `Sinal do aditivo ${o.numero}` : "Sinal", r.sinal, hoje());
  let ordem = Math.max(0, ...b.etapas.filter((e) => e.obra_id === obra.id).map((e) => e.ordem));
  for (const e of r.etapas.filter(temTrabalho)) {
    const nova: Linha = { id: id(), obra_id: obra.id, orcamento_id: i, ordem: ++ordem, nome: e.nome, dias: e.dias, espera: e.espera, paralela: e.paralela, pessoas: e.pessoas, valor: e.valor, previsto_inicio: null, previsto_fim: null, iniciada_em: null, concluida_em: null, atraso: 0, atraso_motivo: "", fotos: [] };
    b.etapas.push(nova);
    if (e.parcela) parcela(nova.id, e.nome, e.parcela, null);
  }
  fixar(obra, adt ? hoje() : undefined, i);
  refresh();
  return obra.id;
});
function fixar(obra: Obra, dia?: string, orc?: number) {
  const es = b.etapas.filter((e) => e.obra_id === obra.id).sort((x, y) => x.ordem - y.ordem);
  const datas = programar(es.map((e) => ({ ...e, iniciadaEm: e.iniciada_em, concluidaEm: e.concluida_em })), obra.inicio!, calendario(b.empresa), dia);
  es.forEach((e, k) => { if (!orc || e.orcamento_id === orc) Object.assign(e, { previsto_inicio: datas[k].inicio, previsto_fim: datas[k].fim }); });
}
export const criarAditivo = async (obra: number) => acao(() => {
  const n = b.orcamentos.filter((o) => o.obra_id === obra && o.tipo === "aditivo").length + 1;
  const r = inserir({ obra_id: obra, tipo: "aditivo", numero: n, sinal: 0, dados: { medidas: semMedidas(), etapas: [novaEtapa({ nome: "Serviço extra" }, b)] } });
  refresh();
  return r;
});

/* ---------- obras ---------- */
const passado = (d: string) => { if (!d || d > hoje()) throw new ErroUso("A data não pode ser depois de hoje."); return d; };
const situacao = (obra: number) => { achar(b.obras, obra, "Obra").status = b.etapas.some((e) => e.obra_id === obra && !e.concluida_em) ? "andamento" : "concluida"; };
const daEtapa = (i: number) => b.parcelas.find((p) => p.etapa_id === i);
export const iniciarEtapa = async (i: number, dia: string) => acao(() => { achar(b.etapas, i, "Etapa").iniciada_em = passado(dia); refresh(); });
export const concluirEtapa = async (i: number, dia: string) => acao(() => {
  const e = achar(b.etapas, i, "Etapa"), p = daEtapa(i);
  passado(dia);
  if (e.iniciada_em && dia < e.iniciada_em) throw new ErroUso(`A etapa começou em ${data(e.iniciada_em)}. A conclusão não pode ser antes disso.`);
  Object.assign(e, { concluida_em: dia, iniciada_em: e.iniciada_em ?? dia });
  if (p) p.vencimento = somarDias(dia, b.empresa.dias_pagamento);
  situacao(e.obra_id);
  refresh();
});
export const desfazerEtapa = async (i: number) => acao(() => {
  const e = achar(b.etapas, i, "Etapa"), p = daEtapa(i);
  if (e.concluida_em) {
    if (p?.pagamentos.length) throw new ErroUso("Esta etapa já tem pagamento. Tire a baixa antes de reabrir.");
    e.concluida_em = null;
    if (p) Object.assign(p, { vencimento: null, cobrada_em: null });
  } else e.iniciada_em = null;
  situacao(e.obra_id);
  refresh();
});
export const registrarAtraso = async (i: number, atraso: number, motivo: string) => acao(() => { Object.assign(achar(b.etapas, i, "Etapa"), { atraso, atraso_motivo: motivo }); refresh(); });
export const mudarInicio = async (i: number, dia: string) => acao(() => { const o = achar(b.obras, i, "Obra"); o.inicio = dia; fixar(o); refresh(); });
export const cobrar = async (i: number, comFotos: boolean) => acao(async () => {
  const p = achar(b.parcelas, i, "Parcela"), o = (await lerObra(p.obra_id))!;
  if (!b.empresa.pix) throw new ErroUso("Cadastre a chave Pix em Empresa antes de cobrar.");
  const falta = p.valor - p.pagamentos.reduce((s, g) => s + g.valor, 0);
  let t = ola(o.cliente) + (p.etapa_id ? `Terminamos a etapa "${p.descricao}" da obra "${o.obra.nome}".\n\n` : `Segue a cobrança do ${p.descricao.toLowerCase()} da obra "${o.obra.nome}".\n\n`);
  t += `Valor: ${reais(falta)}${falta < p.valor ? ` (restante de ${reais(p.valor)})` : ""}\nVencimento: ${data(p.vencimento)}\nChave Pix: ${b.empresa.pix}`;
  if (comFotos && p.etapa_id) t += `\n\nFotos da etapa:\n${await documento(p.orcamento_id, "fotos", { etapaId: p.etapa_id })}`;
  p.cobrada_em = hoje();
  refresh();
  return linkWhatsapp(o.cliente.whatsapp, t);
});
export const darBaixa = async (i: number, valor: number, dia: string) => acao(() => {
  const p = achar(b.parcelas, i, "Parcela"), falta = p.valor - p.pagamentos.reduce((s, g) => s + g.valor, 0);
  passado(dia);
  if (valor <= 0) throw new ErroUso("Digite o valor recebido.");
  if (valor > falta) throw new ErroUso(`O valor passa do que falta receber (${reais(falta)}).`);
  p.pagamentos.push({ id: id(), valor, data: dia });
  refresh();
});
export const tirarBaixa = async (i: number) => acao(() => { for (const p of b.parcelas) p.pagamentos = p.pagamentos.filter((g) => g.id !== i); refresh(); });
export const anexarFoto = async (i: number, arq: string) => acao(() => { achar(b.etapas, i, "Etapa").fotos.push(arq); refresh(); });
export const tirarFoto = async (arq: string) => acao(() => { for (const e of b.etapas) e.fotos = e.fotos.filter((f) => f !== arq); refresh(); });
export const salvarObra = async (i: number, d: { nome: string; endereco: string; plantaId: string | null }) => acao(() => {
  Object.assign(achar(b.obras, i, "Obra"), { nome: d.nome, endereco: d.endereco, planta_id: d.plantaId });
  refresh();
});

/* ---------- cenário ---------- */
const planta = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 860 720"><rect width="860" height="720" fill="#fff"/><g fill="none" stroke="#26292c" stroke-width="10"><path d="M80 80H780V640H80ZM430 80V640M430 360H780M80 420H430"/></g><g stroke="#fff" stroke-width="14"><path d="M200 640h90M430 200v80M430 460v80M250 420h80"/></g><g stroke="#e8590c" stroke-width="6"><path d="M140 80h130M540 80h130M780 450v110"/></g><g font-family="sans-serif" font-size="26" fill="#26292c" text-anchor="middle"><text x="255" y="240">Sala 5,00 × 4,85</text><text x="605" y="220">Quarto 1 5,00 × 4,00</text><text x="605" y="500">Quarto 2 5,00 × 4,00</text><text x="255" y="540">Cozinha 5,00 × 3,15</text></g><text x="430" y="690" font-family="sans-serif" font-size="22" fill="#565c61" text-anchor="middle">Planta fictícia, medidas em metros</text></svg>`;
const amb = (nome: string, comprimento: number, largura: number, compartilhada: number, porta: number, janela: number) => ({
  id: nome, nome, comprimento, largura, peDireito: 2.8, compartilhada,
  aberturas: [{ tipo: "porta" as const, largura: 0.8, altura: 2.1, quantidade: porta, repetida: false }, { tipo: "janela" as const, largura: 1.5, altura: 1, quantidade: janela, repetida: false }],
});
export async function recomecar() {
  const { modelo_contrato, nao_incluido, ...resto } = copia(cadastros) as any;
  b = {
    n: 40, ...resto, clientes: [], obras: [], orcamentos: [], etapas: [], parcelas: [], arquivos: {}, docs: {},
    empresa: { nome: "Ergue", responsavel: "Responsável de exemplo", documento: "52998224725", telefone: "11900000000", endereco: "Rua de Exemplo, 100, Campinas", pix: "pix@exemplo.com", logo_id: null, margem: 10, sinal: 15, validade_dias: 15, dias_pagamento: 3, sabado: false, feriados: [], nao_incluido, garantia: "prazo a definir com o advogado", foro: "Campinas", modelo_contrato },
  };
  const ok = async <T,>(r: Promise<{ ok: true; dados: T } | { ok: false; erro: string }>) => { const x = await r; if (!x.ok) throw new Error(x.erro); return x.dados; };
  const cli = (nome: string, fim: string, documento = "") => ok(salvarCliente({ nome, whatsapp: `(11) 90000-000${fim}`, documento, endereco: `Rua Fictícia, ${fim}0, Campinas` }));
  const arq = novoArquivo("image/svg+xml", "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(planta))));
  const [ana, carlos, julia] = [await cli("Ana Exemplo", "1", "11144477735"), await cli("Carlos Exemplo", "2"), await cli("Júlia Exemplo", "3")];
  const modelo = (n: string) => b.modelos.find((m) => m.nome === n)!.id;
  const novo = async (clienteId: number, obra: string, m: string, plantaId: string | null, f: (o: Orcamento) => void) => {
    const i = await ok(criarOrcamento({ clienteId, obra, endereco: "", plantaId, modeloId: modelo(m) }));
    const o = achar(b.orcamentos, i, "");
    f(o);
    o.valor = calcular(o.dados, o.margem, o.sinal).valor;
    return i;
  };
  const casa = [amb("Sala", 5, 4.85, 0, 1, 1), amb("Quarto 1", 5, 4, 4, 1, 1), amb("Quarto 2", 5, 4, 9, 1, 1), amb("Cozinha", 5, 3.15, 8.15, 1, 0)];

  const c = await novo(ana, "Casa da Ana", "Casa pré-moldada", arq, (o) => { o.dados.medidas.ambientes = casa; });
  await ok(enviarOrcamento(c));
  const inicio = somarDias(hoje(), -32);
  const obra = await ok(aprovar(c, inicio));
  const es = b.etapas.filter((e) => e.obra_id === obra), ps = b.parcelas.filter((p) => p.obra_id === obra);
  ps[0].vencimento = inicio;
  ps[0].pagamentos = [{ id: id(), valor: ps[0].valor, data: inicio }];
  const feita = (k: number, depois: number) => {
    const fim = somarDias(es[k].previsto_fim!, depois);
    Object.assign(es[k], { iniciada_em: es[k].previsto_inicio, concluida_em: fim });
    daEtapa(es[k].id)!.vencimento = somarDias(fim, 3);
  };
  feita(0, 0);
  const p1 = daEtapa(es[0].id)!;
  p1.pagamentos = [{ id: id(), valor: p1.valor, data: somarDias(es[0].concluida_em!, 2) }];
  feita(1, 3);
  Object.assign(es[1], { atraso: 2, atraso_motivo: "Chuva" });
  es[2].iniciada_em = somarDias(es[1].concluida_em!, 1);
  Object.assign(b.orcamentos.find((o) => o.id === c)!, { enviado_em: somarDias(inicio, -8), aprovado_em: somarDias(inicio, -3), validade: somarDias(inicio, 7) });

  const s = await novo(carlos, "Portão e grades do Carlos", "Serralheria", null, (o) => {
    const p = (servico: string, nome: string, largura: number, altura: number, quantidade: number) => {
      o.dados.etapas.flatMap((e) => e.itens).find((i) => i.nome === servico)!.pecas = [{ id: nome, nome, largura, altura, quantidade }];
    };
    p("Portão de correr", "Portão da garagem", 3, 2.2, 1);
    p("Grade de janela", "Grade dos quartos", 1.2, 1, 3);
    p("Guarda-corpo", "Guarda-corpo da varanda", 4.5, 1.1, 1);
  });
  await ok(enviarOrcamento(s));
  await novo(julia, "Reforma da Júlia", "Reforma", arq, (o) => { o.dados.medidas.ambientes = casa.slice(0, 2); });
  guardar();
}
export async function abrir() {
  try { const x = sessionStorage.getItem(CHAVE); if (x) { b = JSON.parse(x); return; } } catch { /* começa do zero */ }
  await recomecar();
}

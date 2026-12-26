import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import puppeteer, { type Browser } from "puppeteer-core";
import { calcular, temTrabalho, type Item, type Resultado } from "./calculo.ts";
import { calendario, lerEmpresa, lerObra, lerOrcamento, type Cliente, type Empresa, type Obra, type Orcamento } from "./consultas.ts";
import { planejar } from "./corte.ts";
import { diferenca, hoje } from "./cronograma.ts";
import { q } from "./db.ts";
import { ErroUso } from "./erro.ts";
import { data, dias, documento, numero, reais, telefone } from "./formato.ts";

export type Tipo = "orcamento" | "insumos" | "contrato" | "cronograma" | "aditivo" | "fotos" | "corte";
export const TITULOS: Record<Tipo, string> = {
  orcamento: "Orçamento", insumos: "Lista de insumos", contrato: "Contrato", cronograma: "Cronograma",
  aditivo: "Termo aditivo", fotos: "Fotos da etapa", corte: "Lista de corte",
};

const esc = (t: unknown) =>
  String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const linhas = (t: string) => esc(t).replace(/\n/g, "<br>");

async function dataUri(id: string) {
  const [a] = await q<{ mime: string; conteudo: Buffer }>("select mime, conteudo from arquivo where id = $1", [id]);
  return `data:${a.mime};base64,${a.conteudo.toString("base64")}`;
}

let fontes: Promise<string> | undefined;
const lerFontes = () =>
  (fontes ??= Promise.all(
    [["barlow", "Barlow", 400], ["barlow", "Barlow", 600], ["barlow-condensed", "Barlow Condensed", 700]].map(async ([pasta, familia, peso]) => {
      const f = await readFile(join(process.cwd(), `node_modules/@fontsource/${pasta}/files/${pasta}-latin-${peso}-normal.woff2`));
      return `@font-face{font-family:"${familia}";font-weight:${peso};src:url(data:font/woff2;base64,${f.toString("base64")})}`;
    }),
  ).then((x) => x.join("")));

const CSS = `
*{box-sizing:border-box}
body{margin:0;font:400 10.5pt/1.45 Barlow,sans-serif;color:#26292c;-webkit-print-color-adjust:exact}
h1,h2,h3,.marca{font-family:"Barlow Condensed",sans-serif;font-weight:700;line-height:1.1;break-after:avoid}
h1{font-size:23pt;margin:0 0 3mm}h2{font-size:14pt;margin:7mm 0 2mm}h3{font-size:11.5pt;margin:5mm 0 1mm}
p{margin:0 0 2.5mm}b{font-weight:600}
.topo{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:1.2mm solid #e8590c;padding-bottom:3mm;margin-bottom:7mm}
.marca{font-size:27pt;letter-spacing:.3pt}.topo img{max-height:18mm;max-width:60mm}.topo svg{height:13mm;display:block}
.contato{text-align:right;font-size:9pt;color:#565c61}
table{width:100%;border-collapse:collapse;margin:2mm 0 4mm;font-variant-numeric:tabular-nums}
thead{display:table-header-group}tr{break-inside:avoid}
th{font-weight:600;font-size:9pt;text-align:left;color:#565c61;border-bottom:.4mm solid #26292c;padding:1.2mm 2mm}
td{border-bottom:.2mm solid #d4d7d9;padding:1.6mm 2mm;vertical-align:top}
.n{text-align:right;white-space:nowrap}.fraco{color:#565c61;font-size:9pt}
tr.total td{border-top:.4mm solid #26292c;border-bottom:0;font-weight:600}
.dados{display:grid;grid-template-columns:1fr 1fr;gap:6mm;margin-bottom:4mm}.dados b{display:block;font-size:9pt;color:#565c61}
.valor{display:flex;justify-content:space-between;align-items:center;background:#2f3336;color:#fff;padding:4mm 5mm;margin:5mm 0;break-inside:avoid}
.valor strong{font:700 23pt/1 "Barlow Condensed"}
.assinaturas{display:grid;grid-template-columns:1fr 1fr;gap:18mm 12mm;margin-top:22mm;break-inside:avoid;text-align:center}
.assinaturas div{border-top:.3mm solid #26292c;padding-top:1.5mm}
.barra{position:relative;height:5mm;background:#eceeef}.barra i{position:absolute;top:0;bottom:0;background:#e8590c;min-width:1mm}.barra i.feita{background:#565c61}
.rascunho{position:fixed;top:42%;left:0;right:0;text-align:center;transform:rotate(-28deg);font:700 92pt "Barlow Condensed";color:#26292c;opacity:.08}
.fotos{display:grid;grid-template-columns:1fr 1fr;gap:5mm}.fotos img{width:100%;max-height:110mm;object-fit:contain;break-inside:avoid}`;

let navegador: Promise<Browser> | undefined;
let ocioso: NodeJS.Timeout | undefined;
/** Fecha o Chromium parado, que ocupa memória demais num servidor pequeno. */
function fecharDepois() {
  clearTimeout(ocioso);
  ocioso = setTimeout(async () => {
    const b = await navegador?.catch(() => undefined);
    if ((await b?.pages())?.length === 1) { navegador = undefined; await b!.close(); } // só a aba vazia inicial
    else if (b) fecharDepois();
  }, 30000);
}
async function abrir() {
  clearTimeout(ocioso);
  const atual = await navegador?.catch(() => undefined);
  if (atual?.connected) return atual;
  navegador = puppeteer.launch({
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  return navegador;
}

async function imprimir(empresa: Empresa, titulo: string, corpo: string, rascunho: boolean) {
  const marca = empresa.logo_id ? `<img src="${await dataUri(empresa.logo_id)}">`
    : empresa.nome.trim().toLowerCase() === "ergue" ? await readFile(join(process.cwd(), "public/logo/logo.svg"), "utf8")
    : `<div class="marca">${esc(empresa.nome)}</div>`;
  const contato = [
    empresa.documento && documento(empresa.documento), empresa.telefone && telefone(empresa.telefone), empresa.pix && `Pix: ${empresa.pix}`,
  ].filter(Boolean).map(esc).join("<br>");
  const html = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>${esc(titulo)}</title><style>${await lerFontes()}${CSS}</style>
    ${rascunho ? '<div class="rascunho">RASCUNHO</div>' : ""}
    <div class="topo">${marca}<div class="contato">${contato}</div></div>${corpo}</html>`;
  const pagina = await (await abrir()).newPage();
  try {
    // O HTML traz textos digitados: nada de script e nada de rede.
    await pagina.setJavaScriptEnabled(false);
    await pagina.setRequestInterception(true);
    pagina.on("request", (r) => (/^(data|about):/.test(r.url()) ? r.continue() : r.abort()));
    await pagina.setContent(html, { waitUntil: "load" });
    return Buffer.from(await pagina.pdf({
      format: "A4", printBackground: true, displayHeaderFooter: true, headerTemplate: "<span></span>",
      footerTemplate: `<div style="width:100%;padding:0 16mm;font:10px sans-serif;color:#565c61;display:flex;justify-content:space-between"><span>${esc(titulo)}</span><span><span class="pageNumber"></span> de <span class="totalPages"></span></span></div>`,
      margin: { top: "14mm", bottom: "17mm", left: "16mm", right: "16mm" },
    }));
  } finally {
    await pagina.close();
    fecharDepois();
  }
}

type Ctx = { empresa: Empresa; orcamento: Orcamento; obra: Obra; cliente: Cliente; r: Resultado };

export const numeroDe = (o: Pick<Orcamento, "obra_id" | "tipo" | "numero" | "versao">) =>
  `${o.obra_id}${o.tipo === "aditivo" ? `-A${o.numero}` : ""}${o.versao > 1 ? ` (versão ${o.versao})` : ""}`;

const partes = ({ cliente, obra }: Ctx) => `<div class="dados">
  <div><b>Cliente</b>${esc(cliente.nome)}<br>${telefone(cliente.whatsapp)}${cliente.documento ? "<br>" + documento(cliente.documento) : ""}</div>
  <div><b>Obra</b>${esc(obra.nome)}<br>${esc(obra.endereco || cliente.endereco)}</div></div>`;

const ativas = (r: Resultado) => r.etapas.filter(temTrabalho);

const metros = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 3 });
const pecasDe = (i: Item) =>
  i.base !== "pecas" ? "" : (i.pecas ?? []).filter((p) => p.quantidade > 0 && p.largura > 0).map((p) =>
    `<br><span class="fraco">${p.quantidade} × ${esc(p.nome || i.nome)}, ${metros(p.largura)}${p.altura ? ` × ${metros(p.altura)}` : ""} m</span>`).join("");

function escopo({ orcamento, r }: Ctx) {
  return `<table><thead><tr><th>Etapa</th><th>Serviços</th><th class="n">Prazo</th></tr></thead>${ativas(r).map((e) => {
    const itens = orcamento.dados.etapas.find((x) => x.id === e.id)!.itens;
    const servicos = itens.flatMap((i, n) => (e.itens[n].quantidade > 0 ? [`${esc(i.nome)}: ${numero(e.itens[n].quantidade)} ${esc(i.unidade)}${pecasDe(i)}`] : []));
    return `<tr><td>${esc(e.nome)}</td><td>${servicos.join("<br>")}</td><td class="n">${dias(e.dias)}${e.espera ? `<br><span class="fraco">+ ${dias(e.espera)} de espera</span>` : ""}</td></tr>`;
  }).join("")}</table>`;
}

function tabelaParcelas({ orcamento, r }: Ctx, quando = "Na conclusão da etapa") {
  return `<table><thead><tr><th>Parcela</th><th>Quando</th><th class="n">Valor</th></tr></thead>
    ${r.sinal ? `<tr><td>Sinal (${numero(orcamento.sinal)}%)</td><td>Na assinatura</td><td class="n">${reais(r.sinal)}</td></tr>` : ""}
    ${ativas(r).filter((e) => e.parcela > 0).map((e) => `<tr><td>${esc(e.nome)}</td><td>${quando}</td><td class="n">${reais(e.parcela)}</td></tr>`).join("")}
    <tr class="total"><td colspan="2">Total</td><td class="n">${reais(r.valor)}</td></tr></table>`;
}

const prazo = (r: Resultado) => `${dias(r.diasTrabalho)} de trabalho${r.diasEspera ? ` + ${dias(r.diasEspera)} de espera (cura)` : ""}`;

function htmlOrcamento(c: Ctx) {
  const { orcamento: o, r } = c;
  return `<h1>${o.tipo === "aditivo" ? "Orçamento de aditivo" : "Orçamento"} nº ${numeroDe(o)}</h1>${partes(c)}
    <h2>O que será feito</h2>
    <table><thead><tr><th>Etapa</th><th>Serviços</th><th class="n">Prazo</th><th class="n">Valor</th><th class="n">Parcela</th></tr></thead>
    ${ativas(r).map((e) => {
      const itens = o.dados.etapas.find((x) => x.id === e.id)!.itens;
      return `<tr><td><b>${esc(e.nome)}</b></td><td>${itens.flatMap((i, n) => (e.itens[n].quantidade > 0 ? [`${esc(i.nome)}, ${numero(e.itens[n].quantidade)} ${esc(i.unidade)}${pecasDe(i)}`] : [])).join("<br>")}</td>
        <td class="n">${dias(e.dias)}${e.espera ? `<br><span class="fraco">+ ${e.espera} de espera</span>` : ""}</td><td class="n">${reais(e.valor)}</td><td class="n">${reais(e.parcela)}</td></tr>`;
    }).join("")}</table>
    <div class="valor"><span>Valor total da mão de obra<br>Prazo: ${prazo(r)}</span><strong>${reais(r.valor)}</strong></div>
    <h2>Forma de pagamento</h2><p>${r.sinal ? `Sinal de ${reais(r.sinal)} para começar, já descontado das parcelas. ` : ""}Cada parcela é paga quando a etapa termina.</p>
    <h2>Não está incluído</h2><p>${linhas(o.nao_incluido) || "Materiais, que são comprados pelo cliente."}</p>
    ${o.observacoes ? `<h2>Observações</h2><p>${linhas(o.observacoes)}</p>` : ""}
    <p><b>${o.validade ? `Orçamento válido até ${data(o.validade)}.` : `Validade: ${dias(o.validade_dias)} depois do envio.`}</b></p>`;
}

function htmlInsumos(c: Ctx) {
  const linha = (i: Resultado["insumos"][number]) =>
    `<tr><td>${esc(i.nome)}</td><td class="n">${numero(i.quantidade)} ${esc(i.unidade)}</td><td>${i.embalagemQtd === 1 && i.embalagemNome === i.unidade ? "" : `${numero(i.embalagens)} × ${/\d/.test(i.embalagemNome) ? esc(i.embalagemNome) : `${numero(i.embalagemQtd)} ${esc(i.unidade)}`}`}</td>`;
  const cab = `<thead><tr><th>Insumo</th><th class="n">Quantidade</th><th>Embalagem</th>`;
  return `<h1>Lista de insumos</h1>${partes(c)}<p>Orçamento nº ${numeroDe(c.orcamento)}. As quantidades já incluem a perda e estão arredondadas para a embalagem.</p>
    <h2>Total para cotar</h2><table>${cab}<th style="width:32mm">Preço</th></tr></thead>${c.r.insumos.map((i) => linha(i) + "<td></td></tr>").join("")}</table>
    <h2>Por etapa</h2>${ativas(c.r).map((e) => {
      const itens = e.insumos.filter((i) => i.embalagens > 0);
      return itens.length ? `<h3>${esc(e.nome)}</h3><table>${cab}</tr></thead>${itens.map((i) => linha(i) + "</tr>").join("")}</table>` : "";
    }).join("")}`;
}

/** Para o serralheiro: o que cortar e como encaixar em cada barra. */
function htmlCorte(c: Ctx) {
  let tem = false;
  const blocos = ativas(c.r).map((e) => {
    const itens = e.insumos.filter((i) => i.cortes.length);
    if (!itens.length) return "";
    return `<h2>${esc(e.nome)}</h2>${itens.map((i) => {
      tem = true;
      const plano = planejar(i.cortes, i.embalagemQtd);
      const n = plano.reduce((s, b) => s + b.quantidade, 0);
      return `<h3>${esc(i.nome)}: ${n} ${n === 1 ? "barra" : "barras"} de ${numero(i.embalagemQtd)} m</h3>
        <table><thead><tr><th>Peça</th><th>Onde vai</th><th class="n">Cortes</th><th class="n">Comprimento</th></tr></thead>
        ${i.cortes.map((k) => `<tr><td>${esc(k.peca)}</td><td>${k.onde}</td><td class="n">${k.quantidade}</td><td class="n">${metros(k.comprimento)} m</td></tr>`).join("")}</table>
        <table><thead><tr><th class="n" style="width:16mm">Barras</th><th>Cortar assim (m)</th><th class="n">Sobra de cada</th></tr></thead>
        ${plano.map((b) => `<tr><td class="n">${b.quantidade} ×</td><td>${agrupar(b.cortes)}</td><td class="n">${metros(b.sobra)} m</td></tr>`).join("")}</table>`;
    }).join("")}`;
  }).join("");
  if (!tem) throw new ErroUso("Este orçamento não tem peças de serralheria com corte de barra.");
  return `<h1>Lista de corte</h1>${partes(c)}<p>Orçamento nº ${numeroDe(c.orcamento)}. Os comprimentos são a medida cheia da peça: desconte a espessura do quadro nas barras de dentro. A conta já tira 3 mm por corte, e o último pedaço da barra pode ficar até 3 mm menor. Corte maior que a barra aparece dividido, para emendar. <b>Confira as medidas no local antes de cortar.</b></p>${blocos}`;
}
function agrupar(cortes: number[]) {
  const g = new Map<number, number>();
  for (const x of cortes) g.set(x, (g.get(x) ?? 0) + 1);
  return [...g].map(([x, n]) => `${n > 1 ? `${n} × ` : ""}${metros(x)}`).join(" + ");
}

const assinaturas = (c: Ctx) => `<p style="margin-top:8mm">Data: ____ / ____ / ________</p><div class="assinaturas">
  <div>${esc(c.cliente.nome)}<br><span class="fraco">Contratante</span></div>
  <div>${esc(c.empresa.responsavel || c.empresa.nome)}<br><span class="fraco">Contratado</span></div>
  <div>Testemunha 1<br><span class="fraco">Nome e CPF</span></div><div>Testemunha 2<br><span class="fraco">Nome e CPF</span></div></div>`;

const ROTULOS: Record<string, string> = {
  cliente_nome: "nome do cliente", cliente_documento: "CPF ou CNPJ do cliente", cliente_endereco: "endereço do cliente", cliente_whatsapp: "WhatsApp do cliente",
  empresa_nome: "nome da empresa", empresa_documento: "CPF ou CNPJ da empresa", empresa_responsavel: "responsável pela empresa",
  empresa_endereco: "endereço da empresa", empresa_telefone: "telefone da empresa", empresa_pix: "chave Pix",
  obra_nome: "nome da obra", obra_endereco: "endereço da obra", nao_incluido: "o que não está incluído",
  data_inicio: "data de início", data_fim: "data de término", garantia: "garantia", foro: "cidade do foro",
};

async function htmlContrato(c: Ctx) {
  const { empresa, cliente, obra } = c;
  const o = (await lerObra(obra.id))!;
  // O contrato leva as datas combinadas, não a previsão de hoje.
  const fim = o.etapas.filter((e) => !e.aditivo).reduce((m, e) => ((e.previsto_fim ?? "") > m ? e.previsto_fim! : m), "");
  const campos: Record<string, string> = {
    cliente_nome: esc(cliente.nome), cliente_documento: cliente.documento && documento(cliente.documento), cliente_endereco: esc(cliente.endereco),
    cliente_whatsapp: telefone(cliente.whatsapp),
    empresa_nome: esc(empresa.nome), empresa_documento: empresa.documento && documento(empresa.documento), empresa_responsavel: esc(empresa.responsavel),
    empresa_endereco: esc(empresa.endereco), empresa_telefone: empresa.telefone && telefone(empresa.telefone), empresa_pix: esc(empresa.pix),
    obra_nome: esc(obra.nome), obra_endereco: esc(obra.endereco || cliente.endereco), orcamento_numero: numeroDe(c.orcamento),
    nao_incluido: linhas(c.orcamento.nao_incluido), data_inicio: obra.inicio ? data(obra.inicio) : "", data_fim: fim ? data(fim) : "",
    valor_total: reais(c.r.valor), dias_pagamento: String(empresa.dias_pagamento), garantia: esc(empresa.garantia), foro: esc(empresa.foro),
    tabela_escopo: escopo(c), tabela_parcelas: tabelaParcelas(c), assinaturas: assinaturas(c),
  };
  const usados = [...new Set([...empresa.modelo_contrato.matchAll(/\{\{\s*([^{}]*?)\s*\}\}/g)].map((m) => m[1]))];
  const faltam = usados.filter((u) => !campos[u]).map((u) => (u in campos ? ROTULOS[u] ?? u : `campo desconhecido {{${u}}} no modelo`));
  if (!empresa.modelo_contrato.trim()) faltam.push("texto do modelo de contrato");
  if (faltam.length) throw new ErroUso(`Para gerar o contrato, falta preencher: ${faltam.join(", ")}.`);
  const troca = (t: string) =>
    esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\{\{\s*([^{}]*?)\s*\}\}/g, (_, k) => campos[k]);
  return empresa.modelo_contrato.split(/\r?\n/).filter((l) => l.trim()).map((l) => {
    if (l.startsWith("## ")) return `<h2>${troca(l.slice(3))}</h2>`;
    if (l.startsWith("# ")) return `<h1>${troca(l.slice(2))}</h1>`;
    if (/^\s*\{\{\s*(tabela_\w+|assinaturas)\s*\}\}\s*$/.test(l)) return troca(l.trim());
    return `<p>${troca(l)}</p>`;
  }).join("");
}

function htmlAditivo(c: Ctx) {
  return `<h1>Termo aditivo nº ${c.orcamento.numero}</h1>${partes(c)}
    <p>As partes acrescentam ao contrato da obra "${esc(c.obra.nome)}" os serviços abaixo, com valor e prazo próprios. As demais cláusulas continuam valendo.</p>
    <h2>Serviços acrescentados</h2>${escopo(c)}<h2>Valor e pagamento</h2>${tabelaParcelas(c)}
    <p>Este aditivo acrescenta ${prazo(c.r)} ao prazo da obra.</p>
    ${c.orcamento.observacoes ? `<p>${linhas(c.orcamento.observacoes)}</p>` : ""}${assinaturas(c)}`;
}

// Vai para o cliente: não mostra quantas pessoas trabalham em cada etapa.
async function htmlCronograma(c: Ctx) {
  const o = (await lerObra(c.obra.id))!;
  const inicio = o.etapas.reduce((m, e) => (e.inicio < m ? e.inicio : m), o.etapas[0].inicio);
  const total = diferenca(inicio, o.fim) + 1;
  return `<h1>Cronograma da obra</h1>${partes(c)}
    <p>De <b>${data(inicio)}</b> a <b>${data(o.fim)}</b>. Datas calculadas em ${data(hoje())}, sem contar domingos${calendario(c.empresa).sabado ? "" : ", sábados"} e feriados.</p>
    <table><thead><tr><th>Etapa</th><th class="n">Início</th><th class="n">Fim</th><th class="n">Dias</th><th style="width:58mm">${data(inicio).slice(0, 5)} <span style="float:right">${data(o.fim).slice(0, 5)}</span></th></tr></thead>
    ${o.etapas.map((e) => `<tr><td>${esc(e.nome)}${e.concluida_em ? ' <span class="fraco">(concluída)</span>' : ""}${e.espera ? `<br><span class="fraco">+ ${dias(e.espera)} de espera</span>` : ""}</td><td class="n">${data(e.inicio)}</td><td class="n">${data(e.fim)}</td><td class="n">${numero(e.dias + e.atraso)}</td>
      <td><div class="barra"><i class="${e.concluida_em ? "feita" : ""}" style="left:${(diferenca(inicio, e.inicio) / total) * 100}%;width:${((diferenca(e.inicio, e.fim) + 1) / total) * 100}%"></i></div></td></tr>`).join("")}</table>`;
}

async function htmlFotos(c: Ctx, etapaId: number) {
  const o = (await lerObra(c.obra.id))!;
  const e = o.etapas.find((x) => x.id === etapaId);
  if (!e?.fotos.length) throw new ErroUso("Esta etapa ainda não tem fotos.");
  const fotos = await Promise.all(e.fotos.map(dataUri));
  return `<h1>${esc(e.nome)}</h1>${partes(c)}${e.concluida_em ? `<p>Etapa concluída em ${data(e.concluida_em)}.</p>` : ""}
    <div class="fotos">${fotos.map((f) => `<img src="${f}">`).join("")}</div>`;
}

/** `validade` permite gerar o PDF final antes de travar o orçamento. */
export async function gerarPdf(orcamentoId: number, tipo: Tipo, op: { etapaId?: number; validade?: string } = {}) {
  const lido = await lerOrcamento(orcamentoId);
  if (!lido) throw new ErroUso("Orçamento não encontrado.");
  const orcamento = { ...lido.orcamento, validade: op.validade ?? lido.orcamento.validade };
  const c: Ctx = { ...lido, orcamento, empresa: await lerEmpresa(), r: calcular(orcamento.dados, orcamento.margem, orcamento.sinal) };
  if (["contrato", "cronograma"].includes(tipo) && (orcamento.status !== "aprovado" || orcamento.tipo !== "original"))
    throw new ErroUso("Contrato e cronograma saem do orçamento aprovado.");
  if (tipo === "aditivo" && (orcamento.status !== "aprovado" || orcamento.tipo !== "aditivo"))
    throw new ErroUso("O termo aditivo sai do aditivo aprovado.");
  const corpo =
    tipo === "orcamento" ? htmlOrcamento(c)
    : tipo === "insumos" ? htmlInsumos(c)
    : tipo === "corte" ? htmlCorte(c)
    : tipo === "contrato" ? await htmlContrato(c)
    : tipo === "aditivo" ? htmlAditivo(c)
    : tipo === "cronograma" ? await htmlCronograma(c)
    : await htmlFotos(c, op.etapaId!);
  const titulo = `${TITULOS[tipo]} ${numeroDe(orcamento)} – ${c.obra.nome}`;
  return { nome: `${titulo}.pdf`, conteudo: await imprimir(c.empresa, titulo, corpo, orcamento.status === "rascunho" && !op.validade) };
}

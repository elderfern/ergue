import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import Cadastros from "../src/app/(sistema)/cadastros/[aba]/page.tsx";
import Empresa from "../src/app/(sistema)/empresa/page.tsx";
import Obra from "../src/app/(sistema)/obras/[id]/page.tsx";
import Obras from "../src/app/(sistema)/obras/page.tsx";
import Orcamento from "../src/app/(sistema)/orcamentos/[id]/page.tsx";
import Novo from "../src/app/(sistema)/orcamentos/novo/page.tsx";
import Orcamentos from "../src/app/(sistema)/orcamentos/page.tsx";
import Inicio from "../src/app/(sistema)/page.tsx";
import { Menu } from "../src/componentes/menu.tsx";
import { telefone } from "../src/lib/formato.ts";
import { gerarPdf, type Tipo } from "../src/lib/pdf.ts";
import { abrir, aoMudar, arquivoUrl, b, novoArquivo, recomecar, refresh } from "./banco.ts";
import { caminho, paraHash, Redirecionar } from "./navegacao.tsx";

type Janela = { t: "doc"; nome: string; html: string } | { t: "zap"; tel: string; texto: string } | { t: "img"; url: string } | { t: "aviso"; texto: string };
let mostrar: (j: Janela) => void = () => {};

async function abrirEndereco(url: string) {
  const zap = url.match(/^https:\/\/wa\.me\/55(\d+)\?text=(.*)$/);
  if (zap) return mostrar({ t: "zap", tel: zap[1], texto: decodeURIComponent(zap[2]) });
  const pdf = url.match(/^\/api\/pdf\/(\d+)\/(\w+)$/);
  if (pdf) {
    try {
      const d = await gerarPdf(Number(pdf[1]), pdf[2] as Tipo);
      mostrar({ t: "doc", nome: d.nome.replace(/\.pdf$/, ""), html: String(d.conteudo) });
    } catch (e: any) { mostrar({ t: "aviso", texto: e.message }); }
    return;
  }
  const doc = url.match(/\/p\/(\w+)$/);
  if (doc && b.docs[doc[1]]) return mostrar({ t: "doc", nome: b.docs[doc[1]].nome.replace(/\.pdf$/, ""), html: b.docs[doc[1]].html });
  if (/^data:image/.test(url)) mostrar({ t: "img", url });
}

// O quadro da demonstração não deixa abrir abas, perguntar "tem certeza?" nem falar com servidor.
window.open = (() => ({ document: { body: {} }, close() {}, location: { set href(u: string) { void abrirEndereco(u); } } })) as any;
window.confirm = () => true;
(globalThis as any).arquivoUrl = arquivoUrl;
const buscar = window.fetch.bind(window);
window.fetch = async (u, op) => {
  if (u !== "/api/upload") return buscar(u, op);
  const f = (op!.body as FormData).get("arquivo") as File;
  if (!/^image\/(png|jpeg|webp)$/.test(f.type)) return Response.json({ erro: "Na demonstração, use uma foto JPG ou PNG. No sistema, PDF também funciona." });
  const url = await new Promise<string>((r) => { const l = new FileReader(); l.onload = () => r(String(l.result)); l.readAsDataURL(f); });
  return Response.json({ id: novoArquivo(f.type, url), mime: f.type });
};
document.addEventListener("click", (e) => {
  const a = (e.target as Element).closest?.("a[target=_blank]");
  if (a) { e.preventDefault(); void abrirEndereco(a.getAttribute("href")!); }
}, true);

const comId = (id: string) => ({ params: Promise.resolve({ id }) });
async function montar(p: string): Promise<ReactNode> {
  const [, a, x] = p.split("/");
  try {
    if (a === "orcamentos") return await (x === "novo" ? Novo() : x ? Orcamento(comId(x)) : Orcamentos());
    if (a === "obras") return await (x ? Obra(comId(x)) : Obras());
    if (a === "cadastros") return await Cadastros({ params: Promise.resolve({ aba: x }) });
    if (a === "empresa") return await Empresa();
    return await Inicio();
  } catch (e) {
    if (e instanceof Redirecionar) { location.replace(paraHash(e.para)); return null; }
    throw e;
  }
}

function App() {
  const [tela, setTela] = useState<{ p: string; corpo: ReactNode }>();
  const [j, setJ] = useState<Janela | null>(null);
  mostrar = setJ;
  useEffect(() => {
    let vez = 0;
    const atualizar = async (novo: boolean) => {
      const n = ++vez, p = caminho(), corpo = await montar(p);
      if (n !== vez || !corpo) return;
      setTela({ p, corpo });
      if (novo) scrollTo(0, 0);
    };
    const mudou = () => atualizar(true);
    addEventListener("hashchange", mudou);
    aoMudar(() => atualizar(false));
    void atualizar(false);
  }, []);
  return (
    <>
      <div className="faixa"><span><b>Demonstração.</b> Pessoas, obras e preços são fictícios, e nada é enviado de verdade.</span>
        <button className="link" onClick={async () => { await recomecar(); location.hash = "inicio"; refresh(); }}>Recomeçar do zero</button></div>
      <div className="quadro"><Menu /><main key={tela?.p}>{tela?.corpo}</main></div>
      {j && <Visor key={JSON.stringify(j).slice(0, 200)} j={j} fechar={() => setJ(null)} />}
    </>
  );
}

function Visor({ j, fechar }: { j: Janela; fechar: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current!.showModal(); }, []);
  const titulo = j.t === "doc" ? j.nome : j.t === "zap" ? "Mensagem pronta no WhatsApp" : j.t === "img" ? "Imagem" : "Não deu para abrir";
  return (
    <dialog ref={ref} onClose={fechar} className={j.t === "doc" ? "visor" : ""} aria-label={titulo}>
      <div className="form"><div className="entre"><h2>{titulo}</h2><button className="botao" onClick={() => ref.current!.close()}>Fechar</button></div>
        {j.t === "aviso" && <p className="aviso">{j.texto}</p>}
        {j.t === "img" && <img src={j.url} alt="" style={{ width: "100%" }} />}
        {j.t === "zap" && <><p className="fraco">No sistema, o WhatsApp abre com esta conversa para {telefone(j.tel)}, e falta só apertar enviar. Toque nos links para ver o que o cliente recebe.</p>
          <div className="zap"><p>{j.texto.split(/(https:\/\/\S+)/).map((x, i) => (i % 2 ? <button key={i} className="link" onClick={() => abrirEndereco(x)}>{x}</button> : x))}</p></div></>}
        {j.t === "doc" && <>{self === top
          ? <div><button className="botao forte" onClick={() => imprimir(j.nome, j.html)}>Salvar em PDF ou imprimir</button></div>
          : <p className="fraco">No sistema, este documento sai em PDF, em folhas A4.</p>}<Folha html={j.html} /></>}
      </div>
    </dialog>
  );
}

/** Folha A4 na tela grande; no celular, o texto se ajusta à largura. Sem `zoom`, que o Safari trata diferente. */
const FOLHA_CSS = `
.corpo{position:relative;background:#fff;text-align:left;-webkit-text-size-adjust:100%;text-size-adjust:100%}
@media screen{.corpo{max-width:794px;margin:0 auto;padding:53px 60px}.rascunho{position:absolute;top:300px;overflow:hidden}}
@media screen and (max-width:860px){
.corpo{padding:20px 16px;font-size:15px;overflow:hidden;overflow-wrap:anywhere}.rascunho{font-size:64px;top:220px}
h1{font-size:26px}h2{font-size:20px;margin:26px 0 8px}h3{font-size:17px}.fraco,.contato,.dados b{font-size:13px}
.topo{gap:12px;margin-bottom:20px}.topo svg{height:36px;flex:none}.dados{gap:14px}
table,tbody,tr,td{display:block;width:auto}thead{display:none}
tr{border-bottom:1px solid #d4d7d9;padding:10px 0}td,tr.total td{border:0;padding:2px 0}tr.total td[data-l]{padding-left:112px}
td.n{text-align:left;white-space:normal}td[data-l]{position:relative;padding-left:112px;min-height:26px}
td[data-l]::before{content:attr(data-l);position:absolute;left:0;width:104px;color:#565c61;font-weight:400}
td:first-child{font-weight:600}td:empty{display:none}td .barra{height:14px;margin-top:6px}
.valor{padding:14px 16px;gap:12px}.valor strong{font-size:26px;white-space:nowrap}
.assinaturas{grid-template-columns:1fr;gap:56px;margin-top:64px}.fotos{grid-template-columns:1fr}
}`;
function encher(el: HTMLElement, html: string) {
  const raiz = el.shadowRoot ?? el.attachShadow({ mode: "open" });
  raiz.innerHTML = `<div class="corpo">${html.replace("</style>", FOLHA_CSS + "</style>").replace("body{margin:0;", ".corpo{margin:0;")}</div>`;
  for (const t of raiz.querySelectorAll("table")) {
    const titulos = [...t.rows[0].cells].map((c) => c.textContent!.trim());
    for (const l of [...t.rows].slice(1)) {
      let n = 0;
      for (const c of l.cells) {
        if (n && !c.querySelector(".barra")) c.dataset.l = titulos[n + c.colSpan - 1] ?? "";
        n += c.colSpan;
      }
    }
  }
}
function Folha({ html }: { html: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { encher(ref.current!, html); }, [html]);
  return <div ref={ref} className="folha" />;
}
/** Manda só o documento para a impressora do aparelho, que também salva em PDF. */
function imprimir(nome: string, html: string) {
  document.getElementById("papel")?.remove();
  const el = document.createElement("div");
  el.id = "papel";
  document.body.append(el);
  encher(el, html);
  const titulo = document.title;
  document.title = nome;
  addEventListener("afterprint", () => { document.title = titulo; }, { once: true });
  window.print();
}

await abrir();
createRoot(document.getElementById("app")!).render(<App />);

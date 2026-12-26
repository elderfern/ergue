import { useEffect, useRef, useState, type ReactNode } from "react";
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
        {j.t === "doc" && <><p className="fraco">No sistema, este documento sai em PDF, em folhas A4.</p><Folha html={j.html} /></>}
      </div>
    </dialog>
  );
}

function Folha({ html }: { html: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!, raiz = el.shadowRoot ?? el.attachShadow({ mode: "open" });
    raiz.innerHTML = `<div class="corpo">${html.replace("body{margin:0;", ".corpo{position:relative;width:794px;padding:53px 60px;background:#fff;").replace(".rascunho{position:fixed;top:42%", ".rascunho{position:absolute;top:300px")}</div>`;
    const corpo = raiz.firstElementChild as HTMLElement;
    const ajustar = () => corpo.style.setProperty("zoom", String(Math.min(1.15, el.clientWidth / 794)));
    const obs = new ResizeObserver(ajustar);
    obs.observe(el);
    return () => obs.disconnect();
  }, [html]);
  return <div ref={ref} className="folha" />;
}

await abrir();
createRoot(document.getElementById("app")!).render(<App />);

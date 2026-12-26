"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Resposta } from "@/lib/acao";
import { lerNumero, numero, reais } from "@/lib/formato";

export function Campo({ rotulo, dica, children }: { rotulo: string; dica?: ReactNode; children: ReactNode }) {
  return <label className="campo"><span>{rotulo}</span>{children}{dica && <small>{dica}</small>}</label>;
}

const escrever = (v: number | null, dinheiro: boolean) =>
  v === null ? "" : dinheiro
    ? (v / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 })
    : String(Math.round(v * 1e4) / 1e4).replace(".", ",");

/** Número com vírgula. Com `dinheiro`, mostra reais e devolve centavos. */
export function Numero({ valor, mudar, dinheiro = false, inteiro = false, sufixo, rotulo, vazio = false }: {
  valor: number | null; mudar: (v: number | null) => void; dinheiro?: boolean; inteiro?: boolean; sufixo?: string; rotulo?: string; vazio?: boolean;
}) {
  const [texto, setTexto] = useState<string | null>(null);
  const campo = (
    <input
      className="num" inputMode="decimal" aria-label={rotulo} value={texto ?? escrever(valor, dinheiro)}
      onFocus={(e) => { setTexto(valor === 0 ? "" : escrever(valor, dinheiro)); const alvo = e.target; requestAnimationFrame(() => alvo.select()); }}
      onBlur={() => setTexto(null)}
      onChange={(e) => {
        setTexto(e.target.value);
        const n = lerNumero(e.target.value, dinheiro);
        if (n === null) { if (!e.target.value.trim()) mudar(vazio ? null : 0); return; }
        mudar(dinheiro ? Math.round(n * 100) : inteiro ? Math.round(n) : n);
      }}
    />
  );
  return sufixo ? <span className="sufixo">{campo}<span>{sufixo}</span></span> : campo;
}

/** Campo calculado que aceita correção à mão e sabe voltar. */
export function Ajuste({ calculado, ajuste, mudar, dinheiro, inteiro, rotulo, sufixo }: {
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

export function Marcar({ valor, mudar, children }: { valor: boolean; mudar: (v: boolean) => void; children: ReactNode }) {
  return <label className="marcar"><input type="checkbox" checked={valor} onChange={(e) => mudar(e.target.checked)} />{children}</label>;
}

export function Janela({ titulo, fechar, children }: { titulo: string; fechar: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} onClose={fechar} aria-label={titulo}>
      <div className="form"><div className="entre"><h2>{titulo}</h2><button type="button" className="link" onClick={() => ref.current?.close()}>Fechar</button></div>{children}</div>
    </dialog>
  );
}

/** Roda uma ação do servidor e cuida de "salvando" e da mensagem de erro. */
export function usarAcao() {
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  async function rodar<T>(fn: () => Promise<Resposta<T>>, depois?: (d: T) => void) {
    setOcupado(true);
    setErro(null);
    try {
      const r = await fn();
      if (r.ok) depois?.(r.dados);
      else setErro(r.erro);
      return r.ok;
    } catch {
      setErro("Sem conexão com o sistema. Confira a internet e tente de novo.");
      return false;
    } finally {
      setOcupado(false);
    }
  }
  return { ocupado, erro, setErro, rodar, aviso: erro && <p className="aviso erro" role="alert">{erro}</p> };
}

/** A aba abre no clique, antes da resposta, senão o navegador bloqueia. */
export async function abrirWhatsapp(rodar: ReturnType<typeof usarAcao>["rodar"], fn: () => Promise<Resposta<string>>) {
  const aba = window.open("", "_blank");
  if (aba) aba.document.body.textContent = "Preparando a mensagem…";
  const ok = await rodar(fn, (url) => { if (aba) aba.location.href = url; else window.location.href = url; });
  if (!ok) aba?.close();
  return ok;
}

export function Arquivo({ rotulo, aceita, enviado, varios = false }: {
  rotulo: string; aceita: string; enviado: (id: string, mime: string) => unknown; varios?: boolean;
}) {
  const [estado, setEstado] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  async function enviar(arquivos: FileList) {
    setEstado("Enviando…");
    try {
      for (const f of arquivos) {
        const corpo = new FormData();
        corpo.set("arquivo", f);
        const r = await (await fetch("/api/upload", { method: "POST", body: corpo })).json();
        if (r.erro) return setEstado(r.erro);
        await enviado(r.id, r.mime);
      }
      setEstado(null);
    } catch {
      setEstado("O envio falhou. Tente de novo.");
    } finally {
      if (ref.current) ref.current.value = "";
    }
  }
  return (
    <span className="linha">
      <button type="button" className="botao mini" onClick={() => ref.current?.click()}>{rotulo}</button>
      <input ref={ref} type="file" hidden accept={aceita} multiple={varios} onChange={(e) => e.target.files?.length && enviar(e.target.files)} />
      {estado && <span role="status">{estado}</span>}
    </span>
  );
}
export const IMAGEM = "image/jpeg,image/png,image/webp";
export const PLANTA = `application/pdf,${IMAGEM}`;

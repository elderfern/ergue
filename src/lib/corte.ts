// Serralheria: das medidas da peça aos cortes, e dos cortes às barras.

export type Por = "quantidade" | "peca" | "contorno" | "largura" | "vertical" | "horizontal";
export type Peca = { id: string; nome: string; largura: number; altura: number; quantidade: number };
export type Corte = { peca: string; onde: string; comprimento: number; quantidade: number };
export type Barra = { cortes: number[]; sobra: number; quantidade: number };

export const ehCorte = (por: Por | undefined) => !!por && por !== "quantidade" && por !== "peca";

const mm = (m: number) => Math.round(m * 1000);
const DISCO = 3; // mm perdidos em cada corte

/** Barras entre as duas pontas do quadro, para o vão não passar do espaçamento em cm. */
export const barrasNoVao = (medida: number, cm: number) =>
  cm > 0 ? Math.max(0, Math.ceil(Math.round((medida * 1e5) / cm) / 1e3) - 1) : 0;

export function cortar(p: Peca, por: Por, consumo: number): Corte[] {
  const corte = (onde: string, comprimento: number, n: number): Corte => ({ peca: p.nome, onde, comprimento, quantidade: Math.round(n) * p.quantidade });
  const r =
    por === "contorno" ? [corte("quadro, em pé", p.altura, 2 * consumo), corte("quadro, deitado", p.largura, 2 * consumo)]
    : por === "largura" ? [corte("na largura", p.largura, consumo)]
    : por === "vertical" ? [corte("barra em pé", p.altura, barrasNoVao(p.largura, consumo))]
    : por === "horizontal" ? [corte("barra deitada", p.largura, barrasNoVao(p.altura, consumo))]
    : [];
  return r.filter((c) => c.quantidade > 0 && c.comprimento > 0);
}

/** Encaixa os cortes nas barras, do maior para o menor. O último corte pode ficar até 3 mm menor:
 * ninguém compra outra barra por isso (2 × 3,00 m saem de uma de 6 m). Corte maior que a barra é emendado. */
export function planejar(cortes: Corte[], barra: number): Barra[] {
  const L = mm(barra);
  const pedacos: number[] = [];
  let inteiras = 0;
  for (const c of cortes) {
    const n = mm(c.comprimento);
    const resto = n % L;
    inteiras += Math.floor(n / L) * c.quantidade;
    if (resto) for (let i = 0; i < c.quantidade; i++) pedacos.push(resto);
  }
  pedacos.sort((a, b) => b - a);
  const barras: { cortes: number[]; livre: number }[] = [];
  for (const x of pedacos) {
    let b = barras.find((y) => y.livre + DISCO >= x);
    if (!b) barras.push((b = { cortes: [], livre: L }));
    b.cortes.push(x);
    b.livre -= x + DISCO;
  }
  const grupos = new Map<string, Barra>();
  const juntar = (cs: number[], livre: number, n = 1) => {
    const g = grupos.get(cs.join());
    if (g) g.quantidade += n;
    else grupos.set(cs.join(), { cortes: cs.map((c) => c / 1000), sobra: Math.max(0, livre) / 1000, quantidade: n });
  };
  if (inteiras) juntar([L], 0, inteiras);
  for (const b of barras) juntar(b.cortes, b.livre);
  return [...grupos.values()];
}

/** Acima disto (peça digitada errada, quase sempre) conta só pelo comprimento, sem encaixar. */
const LIMITE = 3000;
export function contarBarras(cortes: Corte[], barra: number) {
  if (cortes.reduce((s, c) => s + c.quantidade, 0) > LIMITE)
    return Math.ceil(cortes.reduce((s, c) => s + c.comprimento * c.quantidade, 0) / barra);
  return planejar(cortes, barra).reduce((s, b) => s + b.quantidade, 0);
}

/** Quanto do serviço as peças somam, na unidade dele. */
export function medirPecas(pecas: Peca[], unidade: string) {
  const u = unidade.trim().toLowerCase();
  return pecas.reduce((s, p) => s + p.quantidade * (u === "m²" || u === "m2" ? p.largura * p.altura : u === "m" || u.startsWith("metro") ? p.largura : 1), 0);
}

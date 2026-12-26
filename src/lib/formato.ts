export const reais = (centavos: number) =>
  (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }).replace(/\u00a0/g, " ");

export const numero = (n: number, casas = 2) => n.toLocaleString("pt-BR", { maximumFractionDigits: casas });

export const data = (d: string | null | undefined) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "–");

export const dias = (n: number) => `${n} ${n === 1 ? "dia" : "dias"}`;
/** "1 Pedreiro", "2 Pedreiros", "2 Pintores"; nome composto fica "2 × Mestre de obras". */
export const gente = (n: number, nome: string) =>
  n === 1 ? `1 ${nome}` : /^\S*r$/i.test(nome) ? `${n} ${nome}es` : /^\S*[aeio]$/i.test(nome) ? `${n} ${nome}s` : `${n} × ${nome}`;
export const pessoas = (n: number) => `${n} ${n === 1 ? "pessoa" : "pessoas"}`;

/** Aceita "1.250,50" e "3.5". Com `dinheiro`, "1.250" é mil duzentos e cinquenta. */
export function lerNumero(texto: string, dinheiro = false): number | null {
  let t = texto.replace(/[R$\s]/g, "");
  if (!t) return null;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (dinheiro && /^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  if (!/^\d*\.?\d*$/.test(t) || t === ".") return null;
  return Number(t);
}

const soDigitos = (t: string) => t.replace(/\D/g, "");

const DDDS = new Set(
  "11 12 13 14 15 16 17 18 19 21 22 24 27 28 31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49 51 53 54 55 61 62 63 64 65 66 67 68 69 71 73 74 75 77 79 81 82 83 84 85 86 87 88 89 91 92 93 94 95 96 97 98 99".split(" "),
);

/** Devolve DDD + número, só dígitos, ou null se não for um telefone brasileiro. */
export function lerTelefone(texto: string): string | null {
  let d = soDigitos(texto);
  if (d.length > 11 && d.startsWith("55")) d = d.slice(2);
  if (!DDDS.has(d.slice(0, 2))) return null;
  if (d.length === 11 && d[2] === "9") return d;
  if (d.length === 10 && /[2-5]/.test(d[2])) return d;
  return null;
}

export const telefone = (d: string) =>
  d.length >= 10 ? `(${d.slice(0, 2)}) ${d.slice(2, -4)}-${d.slice(-4)}` : d;

function digito(base: string, pesos: number[]) {
  const soma = pesos.reduce((s, p, i) => s + (base.charCodeAt(i) - 48) * p, 0);
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}

/** CPF ou CNPJ válido, sem pontuação. Aceita o CNPJ com letras. */
export function lerDocumento(texto: string): string | null {
  const d = texto.toUpperCase().replace(/[^0-9A-Z]/g, "");
  if (/^(.)\1+$/.test(d)) return null;
  if (/^\d{11}$/.test(d)) {
    const p = [11, 10, 9, 8, 7, 6, 5, 4, 3, 2];
    return digito(d, p.slice(1)) === +d[9] && digito(d, p) === +d[10] ? d : null;
  }
  if (/^[0-9A-Z]{12}\d{2}$/.test(d)) {
    const p = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    return digito(d, p.slice(1)) === +d[12] && digito(d, p) === +d[13] ? d : null;
  }
  return null;
}

export const documento = (d: string) =>
  d.length === 11
    ? d.replace(/(.{3})(.{3})(.{3})(.{2})/, "$1.$2.$3-$4")
    : d.replace(/(.{2})(.{3})(.{3})(.{4})(.{2})/, "$1.$2.$3/$4-$5");

export const linkWhatsapp = (tel: string, mensagem: string) =>
  `https://wa.me/55${tel}?text=${encodeURIComponent(mensagem)}`;

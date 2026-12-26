// Datas da obra. Datas são sempre texto "AAAA-MM-DD", sem fuso.

export type Calendario = { sabado: boolean; feriados: string[] };

export type EtapaPrazo = {
  dias: number;
  espera: number;
  paralela: boolean;
  atraso?: number;
  iniciadaEm?: string | null;
  concluidaEm?: string | null;
};

export type Periodo = { inicio: string; fim: string };

const DIA = 86400000;
const ms = (d: string) => Date.parse(d + "T00:00:00Z");
const texto = (n: number) => new Date(n).toISOString().slice(0, 10);

export const somarDias = (d: string, n: number) => texto(ms(d) + n * DIA);
export const diferenca = (de: string, ate: string) => Math.round((ms(ate) - ms(de)) / DIA);
const maior = (a: string, b: string) => (a > b ? a : b);

export function hoje() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

function pascoa(ano: number) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

const FIXOS = ["01-01", "04-21", "05-01", "09-07", "10-12", "11-02", "11-15", "11-20", "12-25"];

/** Feriados nacionais. Os da cidade entram em Empresa. */
export function ehFeriado(d: string, extras: string[]) {
  return (
    FIXOS.includes(d.slice(5)) ||
    extras.includes(d) ||
    d === somarDias(pascoa(Number(d.slice(0, 4))), -2)
  );
}

export function ehDiaDeTrabalho(d: string, c: Calendario) {
  const semana = new Date(ms(d)).getUTCDay();
  if (semana === 0 || (semana === 6 && !c.sabado)) return false;
  return !ehFeriado(d, c.feriados);
}

export function proximoDiaDeTrabalho(d: string, c: Calendario) {
  while (!ehDiaDeTrabalho(d, c)) d = somarDias(d, 1);
  return d;
}

/** Último dia de um serviço que começa em `inicio` e dura `dias` de trabalho. */
export function fimDoTrabalho(inicio: string, dias: number, c: Calendario) {
  let d = proximoDiaDeTrabalho(inicio, c);
  for (let i = 1; i < dias; i++) d = proximoDiaDeTrabalho(somarDias(d, 1), c);
  return d;
}

/**
 * Datas de cada etapa. O que já aconteceu vale mais que a previsão; com `hoje`,
 * etapa não iniciada nunca fica prevista para o passado.
 */
export function programar(
  etapas: EtapaPrazo[],
  inicioObra: string,
  c: Calendario,
  hoje?: string,
): Periodo[] {
  let inicioGrupo = inicioObra;
  let liberada = inicioObra;
  return etapas.map((e, i) => {
    const paralela = i > 0 && e.paralela;
    let base = paralela ? inicioGrupo : liberada;
    if (hoje && !e.iniciadaEm) base = maior(base, hoje);
    const inicio = e.iniciadaEm ?? proximoDiaDeTrabalho(base, c);
    const dias = e.dias + (e.atraso ?? 0);
    let fim = e.concluidaEm ?? fimDoTrabalho(inicio, dias, c);
    if (hoje && e.iniciadaEm && !e.concluidaEm) fim = maior(fim, hoje);
    // Espera (cura do concreto) corre em dias corridos.
    const livre = somarDias(fim, (dias > 0 || e.concluidaEm ? 1 : 0) + e.espera);
    if (paralela) liberada = maior(liberada, livre);
    else {
      inicioGrupo = inicio;
      liberada = livre;
    }
    return { inicio, fim };
  });
}

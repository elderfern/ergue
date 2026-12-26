// Regras de cálculo do orçamento. Sem banco e sem tela: entra medida, sai número.
// Dinheiro é sempre inteiro, em centavos.
import { contarBarras, cortar, ehCorte, medirPecas, type Corte, type Peca, type Por } from "./corte.ts";

export type Abertura = {
  tipo: "porta" | "janela";
  largura: number;
  altura: number;
  quantidade: number;
  /** Porta entre dois ambientes: já foi lançada no outro lado. */
  repetida: boolean;
};

export type Ambiente = {
  id: string;
  nome: string;
  comprimento: number;
  largura: number;
  peDireito: number;
  /** Metros de parede divididos com outro ambiente que já os contou. */
  compartilhada: number;
  aberturas: Abertura[];
};

export type Totais = { piso: number; parede: number; revestimento: number; perimetro: number };

export type Medidas = { modo: "ambientes" | "area"; ambientes: Ambiente[]; direta: Totais };

export type Base = keyof Totais | "digitada" | "pecas";

export type InsumoCopia = {
  insumoId: number;
  nome: string;
  unidade: string;
  embalagemNome: string;
  embalagemQtd: number;
  /** Porcentagem: 5 = 5%. */
  perda: number;
  preco: number | null;
  consumo: number;
  /** Ausente em orçamentos antigos: vale "quantidade". */
  por?: Por;
};

export type EquipeCopia = { funcaoId: number; nome: string; pessoas: number; diaria: number };

export type Item = {
  id: string;
  servicoId: number;
  nome: string;
  unidade: string;
  rendimento: number;
  conferido: boolean;
  insumos: InsumoCopia[];
  equipe: EquipeCopia[];
  /** Gente escolhida só para este orçamento. Ausente: vale a equipe do cadastro. */
  equipeAjustada?: EquipeCopia[];
  base: Base;
  fator: number;
  quantidadeDigitada: number;
  /** Peças de serralheria, quando a base é "pecas". */
  pecas?: Peca[];
  ajusteQuantidade: number | null;
  ajusteDias: number | null;
  ajusteValor: number | null;
};

export type Etapa = {
  id: string;
  nome: string;
  espera: number;
  paralela: boolean;
  itens: Item[];
  ajusteDias: number | null;
  ajusteValor: number | null;
  /** Embalagens por insumo, quando o Kleber corrige à mão. */
  ajusteInsumos: Record<string, number>;
};

export type Dados = { medidas: Medidas; etapas: Etapa[] };

export type ItemCalculado = {
  id: string;
  quantidadeCalculada: number;
  quantidade: number;
  diasCalculados: number;
  dias: number;
  equipeDia: number;
  valorCalculado: number;
  valor: number;
};

export type InsumoCalculado = {
  insumoId: number;
  nome: string;
  unidade: string;
  embalagemNome: string;
  embalagemQtd: number;
  necessario: number;
  embalagensCalculadas: number;
  embalagens: number;
  quantidade: number;
  custo: number | null;
  cortes: Corte[];
};

export type EtapaCalculada = {
  id: string;
  nome: string;
  espera: number;
  paralela: boolean;
  itens: ItemCalculado[];
  insumos: InsumoCalculado[];
  pessoas: number;
  equipe: { nome: string; pessoas: number }[];
  maoDeObra: number;
  diasCalculados: number;
  dias: number;
  valorCalculado: number;
  valor: number;
  parcela: number;
};

export type Resultado = {
  totais: Totais;
  etapas: EtapaCalculada[];
  insumos: InsumoCalculado[];
  custoInsumos: number;
  insumosSemPreco: number;
  valor: number;
  sinal: number;
  diasTrabalho: number;
  diasEspera: number;
};

/** Tira o ruído do ponto flutuante (120 × 12,5 × 1,05 dá 1575,0000000000002). */
const limpo = (n: number) => Math.round(n * 1e6) / 1e6;
const paraCima = (n: number) => Math.ceil(limpo(n));

export function medirAmbiente(a: Ambiente): Totais {
  const perimetro = 2 * (a.comprimento + a.largura);
  const area = (x: Abertura) => x.largura * x.altura * x.quantidade;
  const todas = a.aberturas.reduce((s, x) => s + area(x), 0);
  const novas = a.aberturas.filter((x) => !x.repetida).reduce((s, x) => s + area(x), 0);
  return {
    piso: limpo(a.comprimento * a.largura),
    perimetro: limpo(perimetro),
    parede: limpo(Math.max(0, Math.max(0, perimetro - a.compartilhada) * a.peDireito - novas)),
    revestimento: limpo(Math.max(0, perimetro * a.peDireito - todas)),
  };
}

export function medir(m: Medidas): Totais {
  if (m.modo === "area") return { ...m.direta };
  const t: Totais = { piso: 0, parede: 0, revestimento: 0, perimetro: 0 };
  for (const a of m.ambientes) {
    const r = medirAmbiente(a);
    for (const k of Object.keys(t) as (keyof Totais)[]) t[k] = limpo(t[k] + r[k]);
  }
  return t;
}

const contar = (e: EquipeCopia[]) => e.reduce((s, x) => s + x.pessoas, 0);
export const equipeDe = (i: Item) => (i.equipeAjustada ?? i.equipe).filter((e) => e.pessoas > 0);
const custoDia = (e: EquipeCopia[]) => e.reduce((t, x) => t + x.pessoas * x.diaria, 0);
/** Dias que a equipe nova leva para o mesmo trabalho. Conta pelo custo e arredonda para cima: mexer na gente nunca baixa o preço. */
export function diasComEquipe(dias: number, antes: EquipeCopia[], agora: EquipeCopia[]) {
  const a = custoDia(antes), b = custoDia(agora);
  return a && b ? paraCima((dias * a) / b) : dias;
}

export function calcularItem(item: Item, totais: Totais): ItemCalculado {
  const quantidadeCalculada = limpo(
    item.base === "digitada" ? item.quantidadeDigitada
    : item.base === "pecas" ? medirPecas(item.pecas ?? [], item.unidade)
    : totais[item.base] * item.fator,
  );
  const quantidade = item.ajusteQuantidade ?? quantidadeCalculada;
  const equipe = equipeDe(item);
  const diasCalculados = diasComEquipe(item.rendimento > 0 ? paraCima(quantidade / item.rendimento) : 0, item.equipe, equipe);
  const dias = item.ajusteDias ?? diasCalculados;
  const equipeDia = custoDia(equipe);
  const valorCalculado = Math.round(dias * equipeDia);
  return {
    id: item.id,
    quantidadeCalculada,
    quantidade,
    diasCalculados,
    dias,
    equipeDia,
    valorCalculado,
    valor: item.ajusteValor ?? valorCalculado,
  };
}

function calcularEtapa(etapa: Etapa, totais: Totais, margem: number): EtapaCalculada {
  const itens = etapa.itens.map((i) => calcularItem(i, totais));

  // O mesmo insumo em dois serviços da etapa é somado antes de arredondar,
  // para não mandar o cliente comprar um saco a mais por serviço.
  const soma = new Map<number, { copia: InsumoCopia; solto: number; cortes: Corte[] }>();
  etapa.itens.forEach((item, n) => {
    for (const c of item.insumos) {
      let s = soma.get(c.insumoId);
      if (!s) soma.set(c.insumoId, (s = { copia: c, solto: 0, cortes: [] }));
      const pecas = item.base === "pecas" ? (item.pecas ?? []) : [];
      if (ehCorte(c.por)) s.cortes.push(...pecas.flatMap((p) => cortar(p, c.por!, c.consumo)));
      else if (c.por === "peca") s.solto += pecas.reduce((t, p) => t + p.quantidade, 0) * c.consumo;
      else s.solto += itens[n].quantidade * c.consumo * (1 + c.perda / 100);
    }
  });
  const insumos: InsumoCalculado[] = [...soma.values()].map(({ copia, solto, cortes }) => {
    // Barra cortada é contada pelo encaixe dos cortes, não por uma perda estimada.
    const necessario = solto + cortes.reduce((t, c) => t + c.comprimento * c.quantidade, 0);
    const embalagensCalculadas = paraCima(solto / copia.embalagemQtd) + contarBarras(cortes, copia.embalagemQtd);
    const embalagens = etapa.ajusteInsumos[copia.insumoId] ?? embalagensCalculadas;
    return {
      insumoId: copia.insumoId,
      nome: copia.nome,
      unidade: copia.unidade,
      embalagemNome: copia.embalagemNome,
      embalagemQtd: copia.embalagemQtd,
      necessario: limpo(necessario),
      embalagensCalculadas,
      embalagens,
      quantidade: limpo(embalagens * copia.embalagemQtd),
      custo: copia.preco === null ? null : Math.round(embalagens * copia.preco),
      cortes,
    };
  });

  const equipe = new Map<string, number>();
  let pessoas = 0;
  etapa.itens.forEach((item, n) => {
    if (itens[n].dias === 0) return;
    const gente = equipeDe(item);
    pessoas = Math.max(pessoas, contar(gente));
    for (const e of gente) equipe.set(e.nome, Math.max(equipe.get(e.nome) ?? 0, e.pessoas));
  });

  const maoDeObra = itens.reduce((s, i) => s + i.valor, 0);
  const diasCalculados = itens.reduce((s, i) => s + i.dias, 0);
  const valorCalculado = Math.round((maoDeObra * Math.round(1e8 + margem * 1e6)) / 1e8);
  return {
    id: etapa.id,
    nome: etapa.nome,
    espera: etapa.espera,
    paralela: etapa.paralela,
    itens,
    insumos,
    pessoas,
    equipe: [...equipe].map(([nome, n]) => ({ nome, pessoas: n })),
    maoDeObra,
    diasCalculados,
    dias: etapa.ajusteDias ?? diasCalculados,
    valorCalculado,
    valor: etapa.ajusteValor ?? valorCalculado,
    parcela: 0,
  };
}

/** Desconta o sinal na mesma proporção; a sobra de centavos vai para a última parcela com valor. */
export function dividirParcelas(valores: number[], sinalPct: number) {
  const total = valores.reduce((s, v) => s + v, 0);
  const sinal = Math.round((total * sinalPct) / 100);
  const parcelas = valores.map((v) => (total ? Math.floor((v * (total - sinal)) / total) : 0));
  const ultima = valores.findLastIndex((v) => v > 0);
  if (ultima >= 0) parcelas[ultima] += total - sinal - parcelas.reduce((s, v) => s + v, 0);
  return { sinal, parcelas };
}

/** Prazo sem data marcada: etapas em paralelo contam uma vez só. */
export function somarPrazo(etapas: { dias: number; espera: number; paralela: boolean }[]) {
  let trabalho = 0;
  let espera = 0;
  let grupo = { dias: 0, espera: 0 };
  const fechar = () => {
    trabalho += grupo.dias;
    espera += grupo.espera;
  };
  etapas.forEach((e, i) => {
    if (i > 0 && e.paralela) {
      if (e.dias + e.espera > grupo.dias + grupo.espera) grupo = { dias: e.dias, espera: e.espera };
    } else {
      fechar();
      grupo = { dias: e.dias, espera: e.espera };
    }
  });
  fechar();
  return { trabalho, espera };
}

export function calcular(dados: Dados, margem: number, sinalPct: number): Resultado {
  const totais = medir(dados.medidas);
  const etapas = dados.etapas.map((e) => calcularEtapa(e, totais, margem));
  const { sinal, parcelas } = dividirParcelas(etapas.map((e) => e.valor), sinalPct);
  etapas.forEach((e, i) => (e.parcela = parcelas[i]));

  const geral = new Map<number, InsumoCalculado>();
  for (const e of etapas)
    for (const i of e.insumos) {
      const g = geral.get(i.insumoId);
      if (!g) geral.set(i.insumoId, { ...i });
      else {
        g.necessario = limpo(g.necessario + i.necessario);
        g.embalagensCalculadas += i.embalagensCalculadas;
        g.embalagens += i.embalagens;
        g.quantidade = limpo(g.quantidade + i.quantidade);
        g.custo = g.custo === null || i.custo === null ? null : g.custo + i.custo;
      }
    }
  const insumos = [...geral.values()].filter((i) => i.embalagens > 0);
  const prazo = somarPrazo(etapas.filter(temTrabalho));
  return {
    totais,
    etapas,
    insumos,
    custoInsumos: insumos.reduce((s, i) => s + (i.custo ?? 0), 0),
    insumosSemPreco: insumos.filter((i) => i.custo === null).length,
    valor: etapas.reduce((s, e) => s + e.valor, 0),
    sinal,
    diasTrabalho: prazo.trabalho,
    diasEspera: prazo.espera,
  };
}

export type Conta = { equipe: { nome: string; diarias: number; diaria: number; total: number }[]; ajustes: number; custo: number; lucro: number };

/** Para onde vai o preço: o que é pago à equipe, por função, e o que sobra. Só para uso interno. */
export function abrirConta(dados: Dados, r: Resultado): Conta {
  const equipe = new Map<string, Conta["equipe"][number]>();
  dados.etapas.forEach((e, n) => e.itens.forEach((i, k) => {
    const { dias } = r.etapas[n].itens[k];
    if (dias) for (const f of equipeDe(i)) {
      const chave = `${f.nome}|${f.diaria}`;
      const x = equipe.get(chave) ?? { nome: f.nome, diarias: 0, diaria: f.diaria, total: 0 };
      x.diarias += dias * f.pessoas;
      x.total = x.diarias * x.diaria;
      equipe.set(chave, x);
    }
  }));
  const custo = r.etapas.reduce((s, e) => s + e.maoDeObra, 0);
  const linhas = [...equipe.values()].sort((a, b) => b.total - a.total);
  return { equipe: linhas, ajustes: custo - linhas.reduce((s, x) => s + x.total, 0), custo, lucro: r.valor - custo };
}

export type GrupoEquipe = { nome: string; quando?: string; servicos: { nome: string; dias: number; pessoas: { nome: string; pessoas: number }[] }[] };

/** Quem vai em cada etapa, serviço por serviço, na ordem das etapas com trabalho. Só para uso interno. */
export const planoEquipe = (dados: Dados, r: Resultado): GrupoEquipe[] =>
  dados.etapas.flatMap((e, n) => (temTrabalho(r.etapas[n]) ? [{
    nome: e.nome,
    servicos: e.itens.flatMap((i, k) => (r.etapas[n].itens[k].dias > 0 ? [{ nome: i.nome, dias: r.etapas[n].itens[k].dias, pessoas: equipeDe(i) }] : [])),
  }] : []));

/** Porcentagem que dá o lucro pedido. Etapa com preço digitado à mão não muda. */
export function margemParaLucro(dados: Dados, r: Resultado, lucro: number) {
  let livre = 0, preso = 0;
  dados.etapas.forEach((e, n) => {
    if (e.ajusteValor === null) livre += r.etapas[n].maoDeObra;
    else preso += e.ajusteValor - r.etapas[n].maoDeObra;
  });
  return livre ? Math.min(1000, Math.max(0, Math.round(((lucro - preso) / livre) * 1e8) / 1e6)) : 0;
}

/** Etapa zerada no modelo (ex.: laje numa casa sem laje) não vai para documento nem parcela. */
export function temTrabalho(e: { dias: number; valor: number }) {
  return e.dias > 0 || e.valor > 0;
}

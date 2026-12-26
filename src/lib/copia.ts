import type { Base, Etapa, Item } from "./calculo.ts";
import type { EtapaModelo, Funcao, Insumo, Servico } from "./consultas.ts";

export type Cadastros = { funcoes: Funcao[]; insumos: Insumo[]; servicos: Servico[] };

/** Copia do cadastro para o orçamento tudo o que entra na conta. */
export function copiarServico(s: Servico, c: Cadastros) {
  const funcao = (id: number) => c.funcoes.find((f) => f.id === id)!;
  const insumo = (id: number) => c.insumos.find((i) => i.id === id)!;
  return {
    servicoId: s.id, nome: s.nome, unidade: s.unidade, rendimento: s.rendimento,
    conferido: s.conferido && s.equipe.every((e) => funcao(e.id).conferido),
    equipe: s.equipe.map((e) => ({ funcaoId: e.id, nome: funcao(e.id).nome, pessoas: e.pessoas, diaria: funcao(e.id).diaria })),
    insumos: s.insumos.map((x) => {
      const i = insumo(x.id);
      return {
        insumoId: i.id, nome: i.nome, unidade: i.unidade, embalagemNome: i.embalagem_nome, embalagemQtd: i.embalagem_qtd,
        perda: i.perda, preco: i.preco, consumo: x.consumo, por: x.por,
      };
    }),
  };
}

export const novoItem = (s: Servico, c: Cadastros, base: Base = s.insumos.some((i) => i.por !== "quantidade") ? "pecas" : "digitada", fator = 1): Item => ({
  id: crypto.randomUUID(), ...copiarServico(s, c), base, fator, quantidadeDigitada: 0, pecas: [],
  ajusteQuantidade: null, ajusteDias: null, ajusteValor: null,
});

export const novaEtapa = (m: Partial<EtapaModelo> & { nome: string }, c: Cadastros): Etapa => ({
  id: crypto.randomUUID(), nome: m.nome, espera: m.espera ?? 0, paralela: m.paralela ?? false,
  ajusteDias: null, ajusteValor: null, ajusteInsumos: {},
  itens: (m.servicos ?? []).flatMap((x) => {
    const s = c.servicos.find((y) => y.id === x.servicoId);
    return s ? [novoItem(s, c, x.base, x.fator)] : [];
  }),
});

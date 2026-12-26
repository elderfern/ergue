import { z } from "zod";
import { lerDocumento, lerTelefone } from "./formato.ts";

const texto = z.string().trim().max(5000);
const nome = z.string().trim().min(1, "Preencha o nome.").max(200);
const medida = z.number().finite().min(0).max(1e7);
const centavos = z.number().int().min(0).max(1e12);
const pct = z.number().min(0).max(100);
const opcional = <T extends z.ZodType>(t: T) => t.nullable();
const inteiro = z.number().int().min(0).max(100000);
const base = z.enum(["piso", "parede", "revestimento", "perimetro", "digitada", "pecas"]);
const por = z.enum(["quantidade", "peca", "contorno", "largura", "vertical", "horizontal"]);
export const dataISO = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida.");
export const id = z.number().int().positive();

const doc = z.string().transform((v, c) => {
  if (!v.trim()) return "";
  const d = lerDocumento(v);
  if (!d) c.addIssue({ code: "custom", message: "CPF ou CNPJ não confere. Veja se falta algum número." });
  return d ?? "";
});
const zap = z.string().transform((v, c) => {
  const d = lerTelefone(v);
  if (!d) c.addIssue({ code: "custom", message: "WhatsApp inválido. Digite com DDD, como (11) 98765-4321." });
  return d ?? "";
});

export const clienteZ = z.object({ id: id.optional(), nome, documento: doc, whatsapp: zap, endereco: texto });
export const funcaoZ = z.object({ id: id.optional(), nome, diaria: centavos });
export const insumoZ = z.object({
  id: id.optional(), nome, unidade: nome, embalagem_nome: nome,
  embalagem_qtd: z.number().positive("A quantidade na embalagem precisa ser maior que zero."), perda: pct, preco: opcional(centavos),
});
const semRepetir = (xs: { id: number }[]) => new Set(xs.map((x) => x.id)).size === xs.length;
export const servicoZ = z.object({
  id: id.optional(), nome, unidade: nome,
  rendimento: z.number().positive("O rendimento por dia precisa ser maior que zero."),
  insumos: z.array(z.object({ id, consumo: medida, por })).refine(semRepetir, "O mesmo insumo aparece duas vezes."),
  equipe: z.array(z.object({ id, pessoas: z.number().int().min(1, "Cada função precisa de pelo menos 1 pessoa.") })).refine(semRepetir, "A mesma função aparece duas vezes."),
});
export const modeloZ = z.object({
  id: id.optional(), nome,
  etapas: z.array(z.object({
    nome, espera: inteiro, paralela: z.boolean(),
    servicos: z.array(z.object({ servicoId: id, base, fator: medida })),
  })).min(1, "O modelo precisa de pelo menos uma etapa."),
});
export const empresaZ = z.object({
  nome, responsavel: texto, documento: doc, telefone: z.union([z.literal(""), zap]), endereco: texto, pix: texto,
  logo_id: opcional(z.uuid()), margem: z.number().min(0).max(1000), sinal: pct,
  validade_dias: inteiro.min(1), dias_pagamento: inteiro, sabado: z.boolean(), feriados: z.array(dataISO),
  nao_incluido: texto, garantia: texto, foro: texto, modelo_contrato: z.string().max(100000),
});

const totais = z.object({ piso: medida, parede: medida, revestimento: medida, perimetro: medida });
export const dadosZ = z.object({
  medidas: z.object({
    modo: z.enum(["ambientes", "area"]),
    direta: totais,
    ambientes: z.array(z.object({
      id: z.string(), nome: texto, comprimento: medida, largura: medida, peDireito: medida, compartilhada: medida,
      aberturas: z.array(z.object({ tipo: z.enum(["porta", "janela"]), largura: medida, altura: medida, quantidade: inteiro, repetida: z.boolean() })),
    })),
  }),
  etapas: z.array(z.object({
    id: z.string(), nome: texto, espera: inteiro, paralela: z.boolean(),
    ajusteDias: opcional(inteiro), ajusteValor: opcional(centavos), ajusteInsumos: z.record(z.string(), inteiro.max(1e7)),
    itens: z.array(z.object({
      id: z.string(), servicoId: id, nome: texto, unidade: texto, rendimento: medida, conferido: z.boolean(),
      insumos: z.array(z.object({
        insumoId: id, nome: texto, unidade: texto, embalagemNome: texto, embalagemQtd: z.number().positive(), perda: pct, preco: opcional(centavos), consumo: medida, por: por.optional(),
      })),
      equipe: z.array(z.object({ funcaoId: id, nome: texto, pessoas: inteiro, diaria: centavos })),
      equipeAjustada: z.array(z.object({ funcaoId: id, nome: texto, pessoas: inteiro.max(100, "Confira a quantidade de pessoas."), diaria: centavos })).max(50).optional(),
      base, fator: medida, quantidadeDigitada: medida,
      pecas: z.array(z.object({ id: z.string(), nome: texto, largura: medida.max(100, "Confira as medidas das peças: passam de 100 m."), altura: medida.max(100, "Confira as medidas das peças: passam de 100 m."), quantidade: inteiro.max(1000, "Confira a quantidade de peças.") })).max(200).optional(),
      ajusteQuantidade: opcional(medida), ajusteDias: opcional(inteiro), ajusteValor: opcional(centavos),
    })),
  })),
});
export const rascunhoZ = z.object({
  margem: z.number().min(0).max(1000), sinal: pct, validade_dias: inteiro.min(1, "A validade precisa ser de pelo menos 1 dia."),
  nao_incluido: texto, observacoes: texto, dados: dadosZ,
});
export type Rascunho = z.infer<typeof rascunhoZ>;

// Números ILUSTRATIVOS para o sistema não começar vazio. Funções e serviços entram com
// conferido = false, e a tela avisa até o Kleber abrir e salvar cada um.
import type { Client } from "pg";

const funcoes: Record<string, number> = {
  Pedreiro: 250, Servente: 150, Armador: 250, Serralheiro: 280, Gesseiro: 250, Pintor: 230, Eletricista: 280, Encanador: 280,
};

// nome: [unidade, embalagem, quantidade na embalagem, perda %]
const insumos: Record<string, [string, string, number, number]> = {
  "Cimento": ["kg", "saco 50 kg", 50, 5],
  "Areia": ["m³", "m³", 0.5, 10],
  "Brita": ["m³", "m³", 0.5, 10],
  "Cal": ["kg", "saco 20 kg", 20, 5],
  "Concreto usinado": ["m³", "m³", 0.5, 5],
  "Malha de aço": ["m²", "painel 2,45 × 6 m", 14.7, 10],
  "Lona plástica": ["m²", "m²", 1, 10],
  "Bloco": ["unidade", "unidade", 1, 5],
  "Laje pré-moldada (vigota e enchimento)": ["m²", "m²", 1, 3],
  "Cano de água 25 mm": ["metro", "barra 6 m", 6, 10],
  "Cano de esgoto 100 mm": ["metro", "barra 6 m", 6, 10],
  "Fio 2,5 mm²": ["metro", "rolo 100 m", 100, 10],
  "Eletroduto": ["metro", "rolo 50 m", 50, 10],
  "Piso cerâmico": ["m²", "m²", 1, 10],
  "Argamassa colante": ["kg", "saco 20 kg", 20, 5],
  "Rejunte": ["kg", "pacote 1 kg", 1, 5],
  "Massa corrida": ["kg", "lata 25 kg", 25, 5],
  "Tinta acrílica": ["litro", "lata 18 L", 18, 5],
  "Placa de gesso": ["m²", "m²", 1, 5],
};

type S = [unidade: string, rendimento: number, equipe: Record<string, number>, consumo: Record<string, number>];
const servicos: Record<string, S> = {
  "Radier": ["m²", 20, { Pedreiro: 2, Armador: 1, Servente: 2 }, { "Concreto usinado": 0.12, "Malha de aço": 1, "Lona plástica": 1, "Brita": 0.05 }],
  "Parede de cintamento": ["m²", 15, { Pedreiro: 2, Servente: 1 }, { "Bloco": 12.5, "Cimento": 4, "Areia": 0.02 }],
  "Laje": ["m²", 15, { Pedreiro: 2, Servente: 2 }, { "Laje pré-moldada (vigota e enchimento)": 1, "Concreto usinado": 0.05, "Malha de aço": 1 }],
  "Hidráulica": ["m²", 15, { Encanador: 1, Servente: 1 }, { "Cano de água 25 mm": 0.6, "Cano de esgoto 100 mm": 0.3 }],
  "Elétrica": ["m²", 20, { Eletricista: 1, Servente: 1 }, { "Fio 2,5 mm²": 5, "Eletroduto": 1.5 }],
  "Reboco": ["m²", 20, { Pedreiro: 2, Servente: 1 }, { "Cimento": 5, "Cal": 3, "Areia": 0.025 }],
  "Piso cerâmico": ["m²", 12, { Pedreiro: 1, Servente: 1 }, { "Piso cerâmico": 1, "Argamassa colante": 5, "Rejunte": 0.3 }],
  "Forro de gesso": ["m²", 20, { Gesseiro: 2 }, { "Placa de gesso": 1 }],
  "Pintura": ["m²", 35, { Pintor: 2 }, { "Massa corrida": 0.7, "Tinta acrílica": 0.2 }],
  "Demolição": ["m²", 20, { Servente: 2 }, {}],
};

type E = [nome: string, espera: number, servicos: [nome: string, base: string][]];
const modelos: Record<string, E[]> = {
  "Casa pré-moldada": [
    ["Fundação e radier", 7, [["Radier", "piso"]]],
    ["Parede de cintamento", 0, [["Parede de cintamento", "parede"]]],
    ["Laje", 14, [["Laje", "piso"]]],
    ["Hidráulica e elétrica", 0, [["Hidráulica", "piso"], ["Elétrica", "piso"]]],
    ["Acabamento", 0, [["Reboco", "revestimento"], ["Piso cerâmico", "piso"]]],
    ["Pintura", 0, [["Pintura", "revestimento"]]],
  ],
  "Reforma": [
    ["Demolição", 0, [["Demolição", "digitada"]]],
    ["Hidráulica e elétrica", 0, [["Hidráulica", "piso"], ["Elétrica", "piso"]]],
    ["Acabamento", 0, [["Reboco", "digitada"], ["Piso cerâmico", "piso"], ["Forro de gesso", "piso"]]],
    ["Pintura", 0, [["Pintura", "revestimento"]]],
  ],
};

export async function semear(c: Client, contrato: string) {
  const id = async (sql: string, v: unknown[]) => (await c.query(sql + " returning id", v)).rows[0].id as number;
  await c.query("insert into empresa (id, modelo_contrato, nao_incluido) values (1, $1, $2)", [
    contrato,
    "Compra de materiais, projetos, cálculo estrutural, responsável técnico, alvarás, taxas e tudo o que não estiver descrito nas etapas.",
  ]);
  const f: Record<string, number> = {}, i: Record<string, number> = {}, s: Record<string, number> = {};
  for (const [nome, valor] of Object.entries(funcoes))
    f[nome] = await id("insert into funcao (nome, diaria, conferido) values ($1, $2, false)", [nome, valor * 100]);
  for (const [nome, v] of Object.entries(insumos))
    i[nome] = await id("insert into insumo (nome, unidade, embalagem_nome, embalagem_qtd, perda) values ($1, $2, $3, $4, $5)", [nome, ...v]);
  for (const [nome, [unidade, rendimento, equipe, consumo]] of Object.entries(servicos)) {
    s[nome] = await id("insert into servico (nome, unidade, rendimento, conferido) values ($1, $2, $3, false)", [nome, unidade, rendimento]);
    for (const [n, q] of Object.entries(equipe)) await c.query("insert into equipe values ($1, $2, $3)", [s[nome], f[n], q]);
    for (const [n, q] of Object.entries(consumo)) await c.query("insert into composicao values ($1, $2, $3)", [s[nome], i[n], q]);
  }
  for (const [nome, etapas] of Object.entries(modelos))
    await c.query("insert into modelo (nome, etapas) values ($1, $2)", [
      nome,
      JSON.stringify(etapas.map(([n, espera, sv]) => ({
        nome: n, espera, paralela: false, servicos: sv.map(([x, base]) => ({ servicoId: s[x], base, fator: 1 })),
      }))),
    ]);
}

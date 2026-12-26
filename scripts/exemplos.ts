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
  await gravarModelos(c, modelos, s);
}

async function gravarModelos(c: Client, modelos: Record<string, E[]>, s: Record<string, number>) {
  for (const [nome, etapas] of Object.entries(modelos))
    await c.query("insert into modelo (nome, etapas) values ($1, $2)", [
      nome,
      JSON.stringify(etapas.map(([n, espera, sv]) => ({
        nome: n, espera, paralela: false, servicos: sv.map(([x, base]) => ({ servicoId: s[x], base, fator: 1 })),
      }))),
    ]);
}

const insumosSerralheria: Record<string, [string, string, number, number]> = {
  "Metalon 50 × 30": ["metro", "barra 6 m", 6, 0],
  "Metalon 30 × 20": ["metro", "barra 6 m", 6, 0],
  "Metalon 20 × 20": ["metro", "barra 6 m", 6, 0],
  "Barra chata 1 × 1/8": ["metro", "barra 6 m", 6, 0],
  "Tubo redondo 2 pol": ["metro", "barra 6 m", 6, 0],
  "Trilho para portão": ["metro", "barra 6 m", 6, 0],
  "Chapa galvanizada nº 18": ["m²", "chapa 2 × 1 m", 2, 10],
  "Perfil U enrijecido 100 mm": ["metro", "barra 6 m", 6, 10],
  "Telha metálica": ["m²", "m²", 1, 10],
  "Parafuso para telha": ["unidade", "cento", 100, 5],
  "Dobradiça para portão": ["unidade", "unidade", 1, 0],
  "Fechadura": ["unidade", "unidade", 1, 0],
  "Roldana para portão": ["unidade", "unidade", 1, 0],
  "Chumbador": ["unidade", "unidade", 1, 0],
  "Eletrodo": ["kg", "pacote 1 kg", 1, 10],
  "Disco de corte": ["unidade", "unidade", 1, 0],
  "Fundo anticorrosivo": ["litro", "lata 3,6 L", 3.6, 5],
  "Esmalte sintético": ["litro", "lata 3,6 L", 3.6, 5],
};
// Em cada consumo: número, ou [número, como conta]. Vertical e horizontal: espaço em cm.
const solda = { "Eletrodo": 0.15, "Disco de corte": 0.3 };
const pintura = { "Fundo anticorrosivo": 0.12, "Esmalte sintético": 0.2 };
type Consumo = Record<string, number | [number, string]>;
const servicosSerralheria: Record<string, [string, number, Record<string, number>, Consumo]> = {
  "Portão de correr": ["m²", 3, { Serralheiro: 1, Servente: 1 }, { "Metalon 50 × 30": [1, "contorno"], "Metalon 30 × 20": [12, "vertical"], "Trilho para portão": [2, "largura"], "Roldana para portão": [2, "peca"], "Fechadura": [1, "peca"], ...solda, ...pintura }],
  "Portão de abrir": ["m²", 3, { Serralheiro: 1, Servente: 1 }, { "Metalon 50 × 30": [1, "contorno"], "Metalon 30 × 20": [12, "vertical"], "Dobradiça para portão": [3, "peca"], "Fechadura": [1, "peca"], ...solda, ...pintura }],
  "Porta de ferro com chapa": ["m²", 3, { Serralheiro: 1, Servente: 1 }, { "Metalon 50 × 30": [1, "contorno"], "Metalon 20 × 20": [60, "horizontal"], "Chapa galvanizada nº 18": 1, "Dobradiça para portão": [3, "peca"], "Fechadura": [1, "peca"], ...solda, ...pintura }],
  "Grade de janela": ["m²", 5, { Serralheiro: 1, Servente: 1 }, { "Barra chata 1 × 1/8": [1, "contorno"], "Metalon 20 × 20": [12, "vertical"], "Chumbador": [4, "peca"], ...solda, ...pintura }],
  "Guarda-corpo": ["metro", 5, { Serralheiro: 1, Servente: 1 }, { "Metalon 50 × 30": [1, "contorno"], "Metalon 20 × 20": [11, "vertical"], "Chumbador": [4, "peca"], ...solda, ...pintura }],
  "Corrimão": ["metro", 10, { Serralheiro: 1, Servente: 1 }, { "Tubo redondo 2 pol": [1, "largura"], "Chumbador": [4, "peca"], ...solda, ...pintura }],
  "Estrutura metálica de telhado": ["m²", 15, { Serralheiro: 2, Servente: 1 }, { "Perfil U enrijecido 100 mm": 1.6, ...solda, "Fundo anticorrosivo": 0.08 }],
  "Cobertura com telha metálica": ["m²", 30, { Serralheiro: 1, Servente: 2 }, { "Telha metálica": 1, "Parafuso para telha": 5 }],
};
const modeloSerralheria: Record<string, E[]> = {
  "Serralheria": [
    ["Portões e portas", 0, [["Portão de correr", "pecas"], ["Portão de abrir", "pecas"], ["Porta de ferro com chapa", "pecas"]]],
    ["Grades e guarda-corpo", 0, [["Grade de janela", "pecas"], ["Guarda-corpo", "pecas"], ["Corrimão", "pecas"]]],
    ["Estrutura e cobertura metálica", 0, [["Estrutura metálica de telhado", "digitada"], ["Cobertura com telha metálica", "digitada"]]],
  ],
};

/** Entra também em quem já usa o sistema: aproveita o que tiver o mesmo nome e não muda nada do que existe. */
export async function semearSerralheria(c: Client) {
  const achar = async (tabela: string, nome: string, sql: string, v: unknown[]) =>
    ((await c.query(`select id from ${tabela} where lower(nome) = lower($1) limit 1`, [nome])).rows[0] ?? (await c.query(sql + " returning id", v)).rows[0]).id as number;
  const s: Record<string, number> = {};
  for (const [nome, [unidade, rendimento, equipe, consumo]] of Object.entries(servicosSerralheria)) {
    const ja = (await c.query("select id from servico where lower(nome) = lower($1)", [nome])).rows[0];
    if (ja) { s[nome] = ja.id; continue; }
    s[nome] = (await c.query("insert into servico (nome, unidade, rendimento, conferido) values ($1, $2, $3, false) returning id", [nome, unidade, rendimento])).rows[0].id;
    for (const [n, q] of Object.entries(equipe))
      await c.query("insert into equipe values ($1, $2, $3)", [s[nome], await achar("funcao", n, "insert into funcao (nome, diaria, conferido) values ($1, $2, false)", [n, funcoes[n] * 100]), q]);
    for (const [n, v] of Object.entries(consumo)) {
      const [q, por] = Array.isArray(v) ? v : [v, "quantidade"];
      const i = await achar("insumo", n, "insert into insumo (nome, unidade, embalagem_nome, embalagem_qtd, perda) values ($1, $2, $3, $4, $5)", [n, ...insumosSerralheria[n]]);
      await c.query("insert into composicao values ($1, $2, $3, $4)", [s[nome], i, q, por]);
    }
  }
  await gravarModelos(c, modeloSerralheria, s);
}

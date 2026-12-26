import { test } from "node:test";
import assert from "node:assert/strict";
import { calcular, type Dados, type Item } from "../src/lib/calculo.ts";
import { barrasNoVao, contarBarras, cortar, medirPecas, planejar, type Peca } from "../src/lib/corte.ts";

const portao: Peca = { id: "p", nome: "Portão", largura: 3, altura: 2.2, quantidade: 1 };

test("barras em pé respeitam o espaçamento máximo", () => {
  assert.equal(barrasNoVao(3, 12), 24); // 25 vãos de 12 cm
  assert.equal(barrasNoVao(1.2, 12), 9);
  assert.equal(barrasNoVao(1.25, 12), 10);
  assert.equal(barrasNoVao(0.1, 12), 0);
  assert.equal(barrasNoVao(3, 0), 0);
});

test("cortes do portão", () => {
  assert.deepEqual(cortar({ ...portao, quantidade: 2 }, "contorno", 1).map((c) => [c.comprimento, c.quantidade]), [[2.2, 4], [3, 4]]);
  assert.deepEqual(cortar(portao, "vertical", 12).map((c) => [c.comprimento, c.quantidade]), [[2.2, 24]]);
});

test("encaixe em barras de 6 m", () => {
  // 2,20 cabe 2 vezes em 6 m: 24 cortes são 12 barras, e não 8,8 pelo comprimento.
  assert.equal(contarBarras(cortar(portao, "vertical", 12), 6), 12);
  assert.equal(contarBarras(cortar(portao, "contorno", 1), 6), 2);
  const c = (comprimento: number, quantidade: number) => ({ peca: "", onde: "", comprimento, quantidade });
  assert.equal(contarBarras([c(3, 2)], 6), 1); // só faltam os 3 mm do disco
  assert.equal(contarBarras([c(3.01, 2)], 6), 2);
  assert.equal(contarBarras([c(6, 3)], 6), 3);
  assert.equal(contarBarras([c(8, 1)], 6), 2); // emenda
  assert.equal(contarBarras([], 6), 0);
});

test("nenhuma barra passa do tamanho e nenhum corte se perde", () => {
  const cortes = [2.21, 1.37, 0.85, 3.4, 5.99].map((comprimento, i) => ({ peca: "", onde: "", comprimento, quantidade: 7 + i }));
  const plano = planejar(cortes, 6);
  for (const b of plano) assert.ok(b.cortes.reduce((s, x) => s + x, 0) + (b.cortes.length - 1) * 0.003 <= 6.003 + 1e-9);
  assert.equal(plano.reduce((s, b) => s + b.quantidade * b.cortes.length, 0), cortes.reduce((s, c) => s + c.quantidade, 0));
});

test("peças medem na unidade do serviço", () => {
  assert.equal(medirPecas([{ ...portao, quantidade: 2 }], "m²"), 13.200000000000001);
  assert.equal(medirPecas([portao], "metro"), 3);
  assert.equal(medirPecas([{ ...portao, quantidade: 4 }], "unidade"), 4);
});

test("serviço de serralheria no orçamento", () => {
  const ins = (insumoId: number, unidade: string, embalagemQtd: number, consumo: number, por: "contorno" | "peca" | "quantidade", perda = 10) =>
    ({ insumoId, nome: "x" + insumoId, unidade, embalagemNome: "e", embalagemQtd, perda, preco: null, consumo, por });
  const item: Item = {
    id: "i", servicoId: 1, nome: "Portão", unidade: "m²", rendimento: 3, conferido: true, base: "pecas", fator: 1, quantidadeDigitada: 0, pecas: [portao],
    insumos: [ins(1, "metro", 6, 1, "contorno"), ins(2, "unidade", 1, 3, "peca"), ins(3, "kg", 1, 0.5, "quantidade")],
    equipe: [{ funcaoId: 1, nome: "Serralheiro", pessoas: 1, diaria: 28000 }], ajusteQuantidade: null, ajusteDias: null, ajusteValor: null,
  };
  const dados: Dados = {
    medidas: { modo: "area", ambientes: [], direta: { piso: 0, parede: 0, revestimento: 0, perimetro: 0 } },
    etapas: [{ id: "e", nome: "Serralheria", espera: 0, paralela: false, itens: [item], ajusteDias: null, ajusteValor: null, ajusteInsumos: {} }],
  };
  const e = calcular(dados, 0, 0).etapas[0];
  assert.deepEqual([e.itens[0].quantidade, e.dias, e.valor], [6.6, 3, 84000]);
  assert.deepEqual(e.insumos.map((i) => i.embalagens), [2, 3, 4]); // 6,6 × 0,5 × 1,1 = 3,63 kg
});

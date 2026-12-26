import { test } from "node:test";
import assert from "node:assert/strict";
import { calcular, calcularItem, dividirParcelas, medirAmbiente, somarPrazo, type Ambiente, type Dados, type Etapa, type Item, abrirConta, margemParaLucro } from "../src/lib/calculo.ts";

const bloco = { insumoId: 1, nome: "Bloco", unidade: "un", embalagemNome: "un", embalagemQtd: 1, perda: 5, preco: 300, consumo: 12.5 };
const cimento = { insumoId: 2, nome: "Cimento", unidade: "kg", embalagemNome: "saco", embalagemQtd: 50, perda: 0, preco: null, consumo: 0.25 };

const item = (x: Partial<Item> = {}): Item => ({
  id: "i1", servicoId: 1, nome: "Alvenaria", unidade: "m²", rendimento: 15, conferido: true,
  insumos: [bloco],
  equipe: [
    { funcaoId: 1, nome: "Pedreiro", pessoas: 2, diaria: 25000 },
    { funcaoId: 2, nome: "Servente", pessoas: 1, diaria: 15000 },
  ],
  base: "parede", fator: 1, quantidadeDigitada: 0, ajusteQuantidade: null, ajusteDias: null, ajusteValor: null, ...x,
});
const etapa = (x: Partial<Etapa> = {}): Etapa => ({
  id: "e1", nome: "Parede", espera: 0, paralela: false, itens: [item()], ajusteDias: null, ajusteValor: null, ajusteInsumos: {}, ...x,
});
const dados = (etapas: Etapa[], parede = 120): Dados => ({
  medidas: { modo: "area", ambientes: [], direta: { piso: 0, parede, revestimento: 0, perimetro: 0 } }, etapas,
});
const sala = (x: Partial<Ambiente> = {}): Ambiente => ({
  id: "a", nome: "Sala", comprimento: 5, largura: 4, peDireito: 2.8, compartilhada: 0,
  aberturas: [
    { tipo: "porta", largura: 0.8, altura: 2.1, quantidade: 1, repetida: false },
    { tipo: "janela", largura: 1.5, altura: 1, quantidade: 2, repetida: false },
  ], ...x,
});

test("exemplo do PRD: 120 m² de parede", () => {
  const r = calcular(dados([etapa()]), 10, 0);
  const e = r.etapas[0];
  assert.equal(e.insumos[0].embalagens, 1575);
  assert.equal(e.dias, 8);
  assert.equal(e.itens[0].equipeDia, 65000);
  assert.equal(e.maoDeObra, 520000);
  assert.equal(r.valor, 572000);
  assert.equal(e.pessoas, 3);
});

test("ambiente calcula piso e parede e desconta aberturas", () => {
  const t = medirAmbiente(sala());
  assert.equal(t.piso, 20);
  assert.equal(t.parede, 45.72); // 18 × 2,8 − 1,68 − 3
  assert.equal(t.revestimento, 45.72);
});

test("parede dividida entre ambientes só é levantada uma vez, mas é rebocada dos dois lados", () => {
  const porta = { tipo: "porta" as const, largura: 0.8, altura: 2.1, quantidade: 1, repetida: true };
  const t = medirAmbiente(sala({ compartilhada: 4, aberturas: [porta] }));
  assert.equal(t.parede, 39.2); // 14 × 2,8
  assert.equal(t.revestimento, 48.72); // 18 × 2,8 − 1,68
});

test("insumo soma na etapa antes de arredondar para a embalagem", () => {
  const a = item({ id: "a", insumos: [cimento] });
  const b = item({ id: "b", insumos: [cimento] });
  const r = calcular(dados([etapa({ itens: [a, b] })], 90), 0, 0);
  assert.equal(r.etapas[0].insumos[0].necessario, 45);
  assert.equal(r.insumos[0].embalagens, 1);
  assert.equal(r.insumos[0].quantidade, 50);
  assert.equal(r.insumosSemPreco, 1);
});

test("ajustes valem sobre o calculado e guardam o calculado", () => {
  const r = calcular(dados([etapa({ itens: [item({ ajusteDias: 10 })], ajusteInsumos: { 1: 1600 } })]), 0, 0);
  const e = r.etapas[0];
  assert.deepEqual([e.itens[0].diasCalculados, e.itens[0].dias, e.valor], [8, 10, 650000]);
  assert.deepEqual([e.insumos[0].embalagensCalculadas, e.insumos[0].embalagens], [1575, 1600]);
  const f = calcular(dados([etapa({ ajusteValor: 600000, ajusteDias: 9 })]), 10, 0).etapas[0];
  assert.deepEqual([f.valorCalculado, f.valor, f.diasCalculados, f.dias], [572000, 600000, 8, 9]);
  const g = calcular(dados([etapa({ itens: [item({ ajusteQuantidade: 30 })] })]), 0, 0).etapas[0];
  assert.deepEqual([g.itens[0].quantidadeCalculada, g.dias, g.insumos[0].embalagens], [120, 2, 394]);
});

test("rendimento zerado não divide por zero", () => {
  assert.equal(calcular(dados([etapa({ itens: [item({ rendimento: 0 })] })]), 0, 0).valor, 0);
});

test("sinal e parcelas sempre fecham no total", () => {
  for (const [valores, pct] of [[[10001, 3333, 6667], 33], [[572000], 20], [[1, 1, 1], 50], [[100, 200, 0], 15], [[0, 0], 10]] as const) {
    const { sinal, parcelas } = dividirParcelas([...valores], pct);
    const total = valores.reduce<number>((s, v) => s + v, 0);
    assert.equal(sinal + parcelas.reduce((s, v) => s + v, 0), total);
    assert.ok(parcelas.every((p, i) => p >= 0 && (valores[i] > 0 || p === 0)));
  }
});

test("prazo conta etapas paralelas uma vez", () => {
  assert.deepEqual(
    somarPrazo([
      { dias: 5, espera: 7, paralela: false },
      { dias: 8, espera: 0, paralela: false },
      { dias: 3, espera: 0, paralela: true },
    ]),
    { trabalho: 13, espera: 7 },
  );
});

test("a conta separa o que é da equipe do que é lucro", () => {
  const f = (nome: string, pessoas: number, diaria: number) => ({ funcaoId: diaria, nome, pessoas, diaria });
  const item = (id: string, dias: number) => ({
    id, servicoId: 1, nome: id, unidade: "m²", rendimento: 10, conferido: true, insumos: [], base: "digitada" as const, fator: 1, quantidadeDigitada: dias * 10,
    equipe: [f("Pedreiro", 2, 25000), f("Ajudante", 1, 15000)], ajusteQuantidade: null, ajusteDias: null, ajusteValor: null,
  });
  const etapa = (id: string, dias: number, ajusteValor: number | null = null) => ({ id, nome: id, espera: 0, paralela: false, itens: [item(id, dias)], ajusteDias: null, ajusteValor, ajusteInsumos: {} });
  const zero = { piso: 0, parede: 0, revestimento: 0, perimetro: 0 };
  const dados: Dados = { medidas: { modo: "area", ambientes: [], direta: zero }, etapas: [etapa("a", 5), etapa("b", 10)] };
  // 15 dias × (2 × 250 + 150) = 9.750
  const c = abrirConta(dados, calcular(dados, 20, 0));
  assert.deepEqual(c.equipe.map((x) => [x.nome, x.diarias, x.total]), [["Pedreiro", 30, 750000], ["Ajudante", 15, 225000]]);
  assert.deepEqual([c.custo, c.lucro, c.ajustes], [975000, 195000, 0]);
  // Pedir o lucro em reais devolve a porcentagem certa, no máximo com centavos de arredondamento por etapa.
  const r = calcular(dados, 0, 0);
  const pedido = calcular(dados, margemParaLucro(dados, r, 400000), 0);
  assert.ok(Math.abs(abrirConta(dados, pedido).lucro - 400000) <= 2);
  // Etapa com preço à mão fica parada; a outra compensa.
  const preso: Dados = { ...dados, etapas: [etapa("a", 5, 400000), etapa("b", 10)] };
  const p = calcular(preso, margemParaLucro(preso, calcular(preso, 0, 0), 200000), 0);
  assert.ok(Math.abs(abrirConta(preso, p).lucro - 200000) <= 2);
});

test("mudar a gente no orçamento muda o prazo e nunca baixa o preço", () => {
  const f = (nome: string, pessoas: number, diaria: number) => ({ funcaoId: diaria, nome, pessoas, diaria });
  const base = {
    id: "x", servicoId: 1, nome: "Reboco", unidade: "m²", rendimento: 20, conferido: true, insumos: [], equipe: [f("Pedreiro", 2, 25000), f("Servente", 2, 15000)],
    base: "digitada" as const, fator: 1, quantidadeDigitada: 100, ajusteQuantidade: null, ajusteDias: null, ajusteValor: null,
  };
  const zero = { piso: 0, parede: 0, revestimento: 0, perimetro: 0 };
  const c = (extra: Partial<Item>) => { const r = calcularItem({ ...base, ...extra }, zero); return [r.dias, r.valor]; };
  assert.deepEqual(c({}), [5, 400000]);
  assert.deepEqual(c({ equipeAjustada: [f("Pedreiro", 1, 25000), f("Servente", 1, 15000)] }), [10, 400000]); // metade da gente, dobro do prazo
  assert.deepEqual(c({ equipeAjustada: [f("Pedreiro", 1, 25000), f("Servente", 2, 15000)] }), [8, 440000]);
  for (let q = 1; q <= 200; q += 7) for (let p = 0; p <= 5; p++) for (let s = p ? 0 : 1; s <= 5; s++) {
    const antes = c({ quantidadeDigitada: q }), agora = c({ quantidadeDigitada: q, equipeAjustada: [f("Pedreiro", p, 25000), f("Servente", s, 15000)] });
    assert.ok(agora[1] >= antes[1], `${q} m², ${p} + ${s}`);
    if (p <= 2 && s <= 2) assert.ok(agora[0] >= antes[0]);
  }
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { ehFeriado, fimDoTrabalho, programar } from "../src/lib/cronograma.ts";

const semSabado = { sabado: false, feriados: [] };
const comSabado = { sabado: true, feriados: [] };
const e = (dias: number, x = {}) => ({ dias, espera: 0, paralela: false, ...x });

test("feriados fixos, sexta-feira santa e da cidade", () => {
  assert.ok(ehFeriado("2027-03-26", [])); // Páscoa em 28/03/2027
  assert.ok(ehFeriado("2026-04-03", []));
  assert.ok(ehFeriado("2027-11-20", []));
  assert.ok(ehFeriado("2027-06-24", ["2027-06-24"]));
  assert.ok(!ehFeriado("2027-06-24", []));
});

test("pula domingo, sábado opcional e feriado", () => {
  assert.equal(fimDoTrabalho("2027-01-08", 2, semSabado), "2027-01-11"); // sexta → segunda
  assert.equal(fimDoTrabalho("2027-01-08", 2, comSabado), "2027-01-09");
  assert.equal(fimDoTrabalho("2027-04-20", 2, comSabado), "2027-04-22");
});

test("sequência, espera em dias corridos e paralelo", () => {
  const p = programar([e(5, { espera: 7 }), e(2), e(4, { paralela: true }), e(1)], "2027-01-04", semSabado);
  assert.deepEqual(p, [
    { inicio: "2027-01-04", fim: "2027-01-08" },
    { inicio: "2027-01-18", fim: "2027-01-19" }, // livre no sábado 16
    { inicio: "2027-01-18", fim: "2027-01-21" },
    { inicio: "2027-01-22", fim: "2027-01-22" },
  ]);
});

test("conclusão real recalcula as próximas", () => {
  const p = programar([e(5, { iniciadaEm: "2027-01-04", concluidaEm: "2027-01-12" }), e(2)], "2027-01-04", semSabado, "2027-01-12");
  assert.deepEqual(p[1], { inicio: "2027-01-13", fim: "2027-01-14" });
});

test("etapa atrasada empurra: em andamento vai até hoje, não iniciada não fica no passado", () => {
  const p = programar([e(2, { iniciadaEm: "2027-01-04" }), e(1)], "2027-01-04", semSabado, "2027-01-13");
  assert.equal(p[0].fim, "2027-01-13");
  assert.equal(p[1].inicio, "2027-01-14");
  assert.equal(programar([e(2)], "2027-01-04", semSabado, "2027-01-13")[0].inicio, "2027-01-13");
});

test("atraso registrado soma dias", () => {
  assert.equal(programar([e(2, { atraso: 3 })], "2027-01-04", semSabado)[0].fim, "2027-01-08");
});

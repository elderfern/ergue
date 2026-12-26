import { test } from "node:test";
import assert from "node:assert/strict";
import { gente, lerDocumento, lerNumero, lerTelefone, documento } from "../src/lib/formato.ts";

test("números como se escreve aqui", () => {
  assert.equal(lerNumero("1.250,50", true), 1250.5);
  assert.equal(lerNumero("1.250", true), 1250);
  assert.equal(lerNumero("3.5"), 3.5);
  assert.equal(lerNumero("3,5"), 3.5);
  assert.equal(lerNumero("abc"), null);
  assert.equal(lerNumero(""), null);
});

test("WhatsApp precisa de DDD válido", () => {
  assert.equal(lerTelefone("(11) 98765-4321"), "11987654321");
  assert.equal(lerTelefone("+55 11 98765-4321"), "11987654321");
  assert.equal(lerTelefone("98765-4321"), null);
  assert.equal(lerTelefone("(20) 98765-4321"), null);
});

test("CPF e CNPJ, inclusive com letras", () => {
  assert.equal(lerDocumento("529.982.247-25"), "52998224725");
  assert.equal(lerDocumento("529.982.247-24"), null);
  assert.equal(lerDocumento("111.111.111-11"), null);
  assert.equal(lerDocumento("11.222.333/0001-81"), "11222333000181");
  assert.equal(lerDocumento("12.ABC.345/01DE-35"), "12ABC34501DE35");
  assert.equal(documento("11222333000181"), "11.222.333/0001-81");
});

test("plural das funções", () => {
  assert.deepEqual([gente(1, "Pedreiro"), gente(2, "Pedreiro"), gente(2, "Pintor"), gente(3, "Eletricista"), gente(2, "Mestre de obras")],
    ["1 Pedreiro", "2 Pedreiros", "2 Pintores", "3 Eletricistas", "2 × Mestre de obras"]);
});

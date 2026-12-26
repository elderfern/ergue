// Gera demo/cadastros.json com os mesmos cadastros de exemplo que o sistema grava no banco.
import { writeFileSync, readFileSync } from "node:fs";
import { semear, semearSerralheria } from "../scripts/exemplos.ts";

const t: Record<string, any[]> = { empresa: [], funcao: [], insumo: [], servico: [], modelo: [], composicao: [], equipe: [] };
const COLUNAS: Record<string, string[]> = { composicao: ["servico_id", "insumo_id", "consumo", "por"], equipe: ["servico_id", "funcao_id", "pessoas"] };
const falso = {
  async query(sql: string, v: any[] = []) {
    const busca = sql.match(/^select id from (\w+) where lower\(nome\)/);
    if (busca) return { rows: t[busca[1]].filter((x) => x.nome.toLowerCase() === v[0].toLowerCase()) };
    const m = sql.match(/^insert into (\w+)(?: \(([^)]+)\))? values \(([^)]+)\)/)!;
    const cols = m[2]?.split(", ") ?? COLUNAS[m[1]];
    const linha: any = { id: t[m[1]].length + 1 };
    m[3].split(", ").forEach((x, i) => (linha[cols[i]] = x[0] === "$" ? v[Number(x.slice(1)) - 1] : JSON.parse(x)));
    t[m[1]].push(linha);
    return { rows: [linha] };
  },
};
await semear(falso as any, readFileSync("db/contrato.txt", "utf8"));
await semearSerralheria(falso as any);
writeFileSync("demo/cadastros.json", JSON.stringify({
  modelo_contrato: t.empresa[0].modelo_contrato, nao_incluido: t.empresa[0].nao_incluido,
  funcoes: t.funcao, insumos: t.insumo.map((i) => ({ preco: null, ...i })),
  servicos: t.servico.map((s) => ({
    ...s,
    insumos: t.composicao.filter((c) => c.servico_id === s.id).map((c) => ({ id: c.insumo_id, consumo: c.consumo, por: c.por ?? "quantidade" })),
    equipe: t.equipe.filter((c) => c.servico_id === s.id).map((c) => ({ id: c.funcao_id, pessoas: c.pessoas })),
  })),
  modelos: t.modelo.map((m) => ({ ...m, etapas: JSON.parse(m.etapas) })),
}, null, 1));

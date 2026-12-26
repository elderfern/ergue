"use server";
import { refresh } from "next/cache";
import { acao } from "@/lib/acao";
import { ehCorte } from "@/lib/corte";
import { q, transacao, type Consulta } from "@/lib/db";
import { ErroUso } from "@/lib/erro";
import { clienteZ, empresaZ, funcaoZ, id as idZ, insumoZ, modeloZ, servicoZ } from "@/lib/esquemas";

/** Insere, ou atualiza se vier com id. Os nomes de coluna são sempre os do esquema, nunca os do navegador. */
async function gravar(c: Consulta, tabela: string, { id, ...campos }: { id?: number; [k: string]: unknown }) {
  const ks = Object.keys(campos);
  const vs = Object.values(campos);
  const [r] = id
    ? await c(`update ${tabela} set ${ks.map((k, i) => `${k} = $${i + 1}`).join(", ")} where id = $${ks.length + 1} returning id`, [...vs, id])
    : await c(`insert into ${tabela} (${ks.join(", ")}) values (${ks.map((_, i) => `$${i + 1}`).join(", ")}) returning id`, vs);
  if (!r) throw new ErroUso("Este cadastro não existe mais.");
  return r.id as number;
}

export async function salvarCliente(d: unknown) {
  return acao(async () => { const r = await gravar(q, "cliente", clienteZ.parse(d)); refresh(); return r; });
}
export async function salvarFuncao(d: unknown) {
  return acao(async () => { const r = await gravar(q, "funcao", { ...funcaoZ.parse(d), conferido: true }); refresh(); return r; });
}
export async function salvarInsumo(d: unknown) {
  return acao(async () => { const r = await gravar(q, "insumo", insumoZ.parse(d)); refresh(); return r; });
}
export async function salvarModelo(d: unknown) {
  return acao(async () => {
    const m = modeloZ.parse(d);
    const r = await gravar(q, "modelo", { ...m, etapas: JSON.stringify(m.etapas) });
    refresh();
    return r;
  });
}
export async function salvarServico(d: unknown) {
  return acao(async () => {
    const { insumos, equipe, ...s } = servicoZ.parse(d);
    for (const i of insumos.filter((x) => ehCorte(x.por))) {
      const [x] = await q("select nome, unidade from insumo where id = $1", [i.id]);
      if (!/^m(etros?)?$/i.test(x?.unidade ?? "")) throw new ErroUso(`Só dá para cortar insumo medido em metro. Confira “${x?.nome}”.`);
      if (i.consumo < 1) throw new ErroUso(`Confira o número de “${x.nome}”: ele precisa ser 1 ou mais.`);
      if (["contorno", "largura"].includes(i.por) && !Number.isInteger(i.consumo)) throw new ErroUso(`Em “${x.nome}”, use um número inteiro de vezes.`);
    }
    const r = await transacao(async (c) => {
      const id = await gravar(c, "servico", { ...s, conferido: true });
      await c("delete from composicao where servico_id = $1", [id]);
      await c("delete from equipe where servico_id = $1", [id]);
      for (const i of insumos) await c("insert into composicao values ($1, $2, $3, $4)", [id, i.id, i.consumo, i.por]);
      for (const e of equipe) await c("insert into equipe values ($1, $2, $3)", [id, e.id, e.pessoas]);
      return id;
    });
    refresh();
    return r;
  });
}

export async function excluir(tipo: "funcao" | "insumo" | "servico" | "modelo", idCru: number) {
  return acao(async () => {
    const id = idZ.parse(idCru);
    if (!["funcao", "insumo", "servico", "modelo"].includes(tipo)) throw new ErroUso("Cadastro desconhecido.");
    const usos =
      tipo === "funcao" ? await q("select s.nome from equipe e join servico s on s.id = e.servico_id where funcao_id = $1", [id])
      : tipo === "insumo" ? await q("select s.nome from composicao c join servico s on s.id = c.servico_id where insumo_id = $1", [id])
      : tipo === "servico"
        ? await q("select nome from modelo where jsonb_path_exists(etapas, '$[*].servicos[*] ? (@.servicoId == $id)', jsonb_build_object('id', $1::int))", [id])
        : [];
    if (usos.length)
      throw new ErroUso(`Não dá para excluir: está em uso em ${usos.map((u) => u.nome).join(", ")}. Tire de lá primeiro.`);
    await q(`delete from ${tipo} where id = $1`, [id]);
    refresh();
  });
}

/** Exclusão a pedido do cliente (LGPD): apaga tudo, inclusive arquivos. */
export async function excluirCliente(idCru: number) {
  return acao(async () => {
    const id = idZ.parse(idCru);
    await transacao(async (c) => {
      const arquivos = await c(
        `select planta_id id from obra where cliente_id = $1 and planta_id is not null
         union select f.arquivo_id from foto f join etapa e on e.id = f.etapa_id join obra o on o.id = e.obra_id where o.cliente_id = $1
         union select d.arquivo_id from documento d join orcamento r on r.id = d.orcamento_id join obra o on o.id = r.obra_id where o.cliente_id = $1`, [id]);
      await c("delete from cliente where id = $1", [id]);
      await c("delete from arquivo where id = any($1)", [arquivos.map((a) => a.id)]);
    });
    refresh();
  });
}

export async function salvarEmpresa(d: unknown) {
  return acao(async () => {
    const e = empresaZ.parse(d);
    if (e.logo_id) {
      const [a] = await q("select mime from arquivo where id = $1", [e.logo_id]);
      if (!a?.mime.startsWith("image/")) throw new ErroUso("A logo precisa ser uma imagem.");
    }
    await gravar(q, "empresa", { ...e, id: 1 });
    refresh();
  });
}

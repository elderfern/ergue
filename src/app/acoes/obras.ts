"use server";
import { refresh } from "next/cache";
import { z } from "zod";
import { acao } from "@/lib/acao";
import { calendario, lerObra } from "@/lib/consultas";
import { hoje, programar, somarDias } from "@/lib/cronograma";
import { q, transacao, type Consulta } from "@/lib/db";
import { guardarPdf, linkPdf } from "@/lib/documentos";
import { ErroUso } from "@/lib/erro";
import { dataISO, id as idZ } from "@/lib/esquemas";
import { data, linkWhatsapp, reais } from "@/lib/formato";
import { gerarPdf } from "@/lib/pdf";

const passado = (d: string) => {
  if (dataISO.parse(d) > hoje()) throw new ErroUso("A data não pode ser depois de hoje.");
  return d;
};
const etapaDe = async (id: number) => {
  const [e] = await q("select * from etapa where id = $1", [idZ.parse(id)]);
  if (!e) throw new ErroUso("Etapa não encontrada.");
  return e;
};
const atualizarStatus = (c: Consulta, obraId: number) =>
  c("update obra set status = case when exists (select 1 from etapa where obra_id = $1 and concluida_em is null) then 'andamento' else 'concluida' end where id = $1", [obraId]);

export async function iniciarEtapa(id: number, dia: string) {
  return acao(async () => {
    await etapaDe(id);
    await q("update etapa set iniciada_em = $2 where id = $1 and concluida_em is null", [id, passado(dia)]);
    refresh();
  });
}

/** Conclui a etapa e deixa a parcela dela pronta para cobrar. */
export async function concluirEtapa(id: number, dia: string) {
  return acao(async () => {
    const e = await etapaDe(id);
    passado(dia);
    if (e.iniciada_em && dia < e.iniciada_em) throw new ErroUso(`A etapa começou em ${data(e.iniciada_em)}. A conclusão não pode ser antes disso.`);
    const { empresa } = (await lerObra(e.obra_id))!;
    await transacao(async (c) => {
      await c("update etapa set concluida_em = $2, iniciada_em = coalesce(iniciada_em, $2) where id = $1", [id, dia]);
      await c("update parcela set vencimento = $2 where etapa_id = $1", [id, somarDias(dia, empresa.dias_pagamento)]);
      await atualizarStatus(c, e.obra_id);
    });
    refresh();
  });
}

/** Desfaz o último passo: conclusão ou início. */
export async function desfazerEtapa(id: number) {
  return acao(async () => {
    const e = await etapaDe(id);
    await transacao(async (c) => {
      if (e.concluida_em) {
        const [pago] = await c("select 1 from pagamento g join parcela p on p.id = g.parcela_id where p.etapa_id = $1", [id]);
        if (pago) throw new ErroUso("Esta etapa já tem pagamento. Tire a baixa antes de reabrir.");
        await c("update etapa set concluida_em = null where id = $1", [id]);
        await c("update parcela set vencimento = null, cobrada_em = null where etapa_id = $1", [id]);
      } else await c("update etapa set iniciada_em = null where id = $1", [id]);
      await atualizarStatus(c, e.obra_id);
    });
    refresh();
  });
}

export async function registrarAtraso(id: number, dias: number, motivo: string) {
  return acao(async () => {
    await etapaDe(id);
    await q("update etapa set atraso = $2, atraso_motivo = $3 where id = $1", [id, z.number().int().min(0).max(1000).parse(dias), z.string().trim().max(300).parse(motivo)]);
    refresh();
  });
}

export async function mudarInicio(obraId: number, dia: string) {
  return acao(async () => {
    const o = await lerObra(idZ.parse(obraId));
    if (!o?.obra.inicio) throw new ErroUso("Obra não encontrada.");
    if (o.etapas.some((e) => e.iniciada_em)) throw new ErroUso("A obra já começou, então a data de início não muda mais.");
    const datas = programar(o.etapas, dataISO.parse(dia), calendario(o.empresa));
    await transacao(async (c) => {
      await c("update obra set inicio = $2 where id = $1", [obraId, dia]);
      for (const [i, e] of o.etapas.entries()) await c("update etapa set previsto_inicio = $2, previsto_fim = $3 where id = $1", [e.id, datas[i].inicio, datas[i].fim]);
    });
    refresh();
  });
}

export async function cobrar(parcelaId: number, comFotos: boolean) {
  return acao(async () => {
    const [p] = await q("select * from parcela where id = $1", [idZ.parse(parcelaId)]);
    if (!p) throw new ErroUso("Parcela não encontrada.");
    if (!p.vencimento) throw new ErroUso("Conclua a etapa antes de cobrar.");
    const o = (await lerObra(p.obra_id))!;
    if (!o.empresa.pix) throw new ErroUso("Cadastre a chave Pix em Empresa antes de cobrar.");
    const falta = p.valor - o.parcelas.find((x) => x.id === parcelaId)!.pago;
    if (falta <= 0) throw new ErroUso("Esta parcela já está paga.");
    let texto = `Olá, ${o.cliente.nome.split(" ")[0]}! Aqui é da ${o.empresa.nome}.\n\n`;
    texto += p.etapa_id ? `Terminamos a etapa "${p.descricao}" da obra "${o.obra.nome}".\n\n` : `Segue a cobrança do ${p.descricao.toLowerCase()} da obra "${o.obra.nome}".\n\n`;
    texto += `Valor: ${reais(falta)}${falta < p.valor ? ` (restante de ${reais(p.valor)})` : ""}\nVencimento: ${data(p.vencimento)}\nChave Pix: ${o.empresa.pix}`;
    if (comFotos && p.etapa_id)
      texto += `\n\nFotos da etapa:\n${await linkPdf(await guardarPdf(q, p.orcamento_id, "fotos", await gerarPdf(p.orcamento_id, "fotos", { etapaId: p.etapa_id }), p.etapa_id))}`;
    await q("update parcela set cobrada_em = $2 where id = $1", [parcelaId, hoje()]);
    refresh();
    return linkWhatsapp(o.cliente.whatsapp, texto);
  });
}

export async function darBaixa(parcelaId: number, valor: number, dia: string) {
  return acao(async () => {
    passado(dia);
    if (!Number.isInteger(valor) || valor <= 0) throw new ErroUso("Digite o valor recebido.");
    await transacao(async (c) => {
      const [p] = await c("select valor from parcela where id = $1 for update", [idZ.parse(parcelaId)]);
      if (!p) throw new ErroUso("Parcela não encontrada.");
      const [{ pago }] = await c("select coalesce(sum(valor), 0) pago from pagamento where parcela_id = $1", [parcelaId]);
      if (valor > p.valor - pago) throw new ErroUso(`O valor passa do que falta receber (${reais(p.valor - pago)}).`);
      await c("insert into pagamento (parcela_id, valor, data) values ($1, $2, $3)", [parcelaId, valor, dia]);
    });
    refresh();
  });
}

export async function tirarBaixa(pagamentoId: number) {
  return acao(async () => { await q("delete from pagamento where id = $1", [idZ.parse(pagamentoId)]); refresh(); });
}

export async function anexarFoto(etapaId: number, arquivoId: string) {
  return acao(async () => {
    await etapaDe(etapaId);
    const [a] = await q("select mime from arquivo where id = $1", [z.uuid().parse(arquivoId)]);
    if (!a?.mime.startsWith("image/")) throw new ErroUso("A foto precisa ser uma imagem.");
    await q("insert into foto (etapa_id, arquivo_id) values ($1, $2)", [etapaId, arquivoId]);
    refresh();
  });
}
export async function tirarFoto(arquivoId: string) {
  return acao(async () => {
    const [f] = await q("delete from foto where arquivo_id = $1 returning arquivo_id", [z.uuid().parse(arquivoId)]);
    if (f) await q("delete from arquivo where id = $1", [arquivoId]);
    refresh();
  });
}

export async function salvarObra(obraId: number, d: { nome: string; endereco: string; plantaId: string | null }) {
  return acao(async () => {
    const v = z.object({ nome: z.string().trim().min(1, "Dê um nome para a obra.").max(200), endereco: z.string().trim().max(500), plantaId: z.uuid().nullable() }).parse(d);
    await q("update obra set nome = $2, endereco = $3, planta_id = $4 where id = $1", [idZ.parse(obraId), v.nome, v.endereco, v.plantaId]);
    refresh();
  });
}

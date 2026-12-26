"use server";
import { refresh } from "next/cache";
import { z } from "zod";
import { acao } from "@/lib/acao";
import { calcular, temTrabalho, type Dados } from "@/lib/calculo";
import { calendario, lerCadastros, lerEmpresa, lerOrcamento, listarModelos } from "@/lib/consultas";
import { novaEtapa } from "@/lib/copia";
import { hoje, programar, somarDias } from "@/lib/cronograma";
import { q, transacao, type Consulta } from "@/lib/db";
import { guardarPdf, linkPdf } from "@/lib/documentos";
import { ErroUso } from "@/lib/erro";
import { dataISO, id as idZ, rascunhoZ, type Rascunho } from "@/lib/esquemas";
import { linkWhatsapp, reais } from "@/lib/formato";
import { gerarPdf, TITULOS, type Tipo } from "@/lib/pdf";

const semMedidas = (): Dados["medidas"] => ({ modo: "ambientes", ambientes: [], direta: { piso: 0, parede: 0, revestimento: 0, perimetro: 0 } });

const inserir = async (c: Consulta, v: { obra_id: number; tipo?: string; numero?: number; versao?: number; margem: number; sinal: number; validade_dias: number; nao_incluido: string; observacoes?: string; dados: Dados }) =>
  (await c(
    `insert into orcamento (obra_id, tipo, numero, versao, margem, sinal, validade_dias, nao_incluido, observacoes, dados, valor)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) returning id`,
    [v.obra_id, v.tipo ?? "original", v.numero ?? 1, v.versao ?? 1, v.margem, v.sinal, v.validade_dias, v.nao_incluido, v.observacoes ?? "",
      JSON.stringify(v.dados), calcular(v.dados, v.margem, v.sinal).valor],
  ))[0].id as number;

const novoZ = z.object({
  clienteId: idZ, obra: z.string().trim().min(1, "Dê um nome para a obra.").max(200), endereco: z.string().trim().max(500),
  plantaId: z.uuid().nullable(), modeloId: idZ,
});
export async function criarOrcamento(d: unknown) {
  return acao(async () => {
    const v = novoZ.parse(d);
    const [empresa, cadastros, modelos] = await Promise.all([lerEmpresa(), lerCadastros(), listarModelos()]);
    const modelo = modelos.find((m) => m.id === v.modeloId);
    if (!modelo) throw new ErroUso("Escolha um modelo de obra.");
    return transacao(async (c) => {
      const [obra] = await c("insert into obra (cliente_id, nome, endereco, planta_id) values ($1, $2, $3, $4) returning id", [v.clienteId, v.obra, v.endereco, v.plantaId]);
      return inserir(c, { ...empresa, obra_id: obra.id, dados: { medidas: semMedidas(), etapas: modelo.etapas.map((e) => novaEtapa(e, cadastros)) } });
    });
  });
}

/** Salvamento automático. `revisao` evita que duas abas abertas apaguem uma o trabalho da outra. */
export async function salvarRascunho(idCru: number, revisao: number, d: Rascunho) {
  return acao(async () => {
    const v = rascunhoZ.parse(d);
    const [r] = await q(
      `update orcamento set margem = $3, sinal = $4, validade_dias = $5, nao_incluido = $6, observacoes = $7, dados = $8, valor = $9, revisao = revisao + 1
       where id = $1 and revisao = $2 and status = 'rascunho' returning revisao`,
      [idZ.parse(idCru), z.number().int().parse(revisao), v.margem, v.sinal, v.validade_dias, v.nao_incluido, v.observacoes, JSON.stringify(v.dados), calcular(v.dados, v.margem, v.sinal).valor],
    );
    if (!r) throw new ErroUso("Este orçamento foi mudado em outra janela. Recarregue a página para continuar.");
    return r.revisao as number;
  });
}

const buscar = async (id: number) => {
  const o = await lerOrcamento(idZ.parse(id));
  if (!o) throw new ErroUso("Orçamento não encontrado.");
  return o;
};

const mensagem = (nome: string, obra: string, corpo: string) => `Olá, ${nome.split(" ")[0]}! Aqui é da Ergue.\n\n${corpo.replace("{obra}", obra)}`;

/** Trava o rascunho, guarda os PDFs e devolve a conversa pronta do WhatsApp. */
export async function enviarOrcamento(id: number) {
  return acao(async () => {
    const { orcamento: o, obra, cliente } = await buscar(id);
    if (o.status !== "rascunho") throw new ErroUso("Este orçamento já foi enviado.");
    const r = calcular(o.dados, o.margem, o.sinal);
    if (r.valor <= 0) throw new ErroUso("O orçamento está com valor zero. Lance as medidas antes de enviar.");
    const validade = somarDias(hoje(), o.validade_dias);
    const pdf = await gerarPdf(id, "orcamento", { validade });
    const lista = r.insumos.length ? await gerarPdf(id, "insumos", { validade }) : null;
    const codigos = await transacao(async (c) => {
      const [ok] = await c("update orcamento set status = 'enviado', validade = $2, enviado_em = $3 where id = $1 and status = 'rascunho' and revisao = $4 returning id", [id, validade, hoje(), o.revisao]);
      if (!ok) throw new ErroUso("O orçamento mudou enquanto o PDF era gerado. Tente enviar de novo.");
      return [await guardarPdf(c, id, "orcamento", pdf), lista && (await guardarPdf(c, id, "insumos", lista))];
    });
    refresh();
    let texto = `Segue o orçamento da obra "{obra}", no valor de ${reais(r.valor)}:\n${await linkPdf(codigos[0]!)}`;
    if (codigos[1]) texto += `\n\nLista de insumos para você cotar:\n${await linkPdf(codigos[1])}`;
    return linkWhatsapp(cliente.whatsapp, mensagem(cliente.nome, obra.nome, texto));
  });
}

export async function enviarDocumento(id: number, tipo: Tipo) {
  return acao(async () => {
    const { orcamento: o, obra, cliente } = await buscar(id);
    if (o.status === "rascunho") throw new ErroUso("Envie o orçamento primeiro.");
    if (!["orcamento", "insumos", "contrato", "cronograma", "aditivo"].includes(tipo)) throw new ErroUso("Documento desconhecido.");
    const codigo = await guardarPdf(q, id, tipo, await gerarPdf(id, tipo));
    return linkWhatsapp(cliente.whatsapp, mensagem(cliente.nome, obra.nome, `${TITULOS[tipo]} da obra "{obra}":\n${await linkPdf(codigo)}`));
  });
}

export async function recusar(id: number) {
  return acao(async () => {
    const [ok] = await q("update orcamento set status = 'recusado' where id = $1 and status in ('enviado', 'vencido') returning id", [idZ.parse(id)]);
    if (!ok) throw new ErroUso("Só dá para recusar um orçamento enviado.");
    refresh();
  });
}

/** Nova versão a partir de qualquer orçamento que ainda não foi aprovado. A anterior fica guardada. */
export async function novaVersao(id: number) {
  return acao(async () => {
    const { orcamento: o } = await buscar(id);
    if (o.status === "aprovado") throw new ErroUso("Orçamento aprovado não muda. Faça um aditivo na tela da obra.");
    return transacao(async (c) => {
      await c("select 1 from obra where id = $1 for update", [o.obra_id]);
      const irmaos = await c("select id, versao, status from orcamento where obra_id = $1 and tipo = $2 and numero = $3 order by versao desc", [o.obra_id, o.tipo, o.numero]);
      if (irmaos.some((x) => x.status === "aprovado")) throw new ErroUso("Outra versão deste orçamento já foi aprovada.");
      if (irmaos[0].status === "rascunho") throw new ErroUso(`A versão ${irmaos[0].versao} ainda está em rascunho. Continue nela.`);
      return inserir(c, { ...o, versao: irmaos[0].versao + 1 });
    });
  });
}

/** Copia para outra obra do mesmo cliente ou de outro. */
export async function duplicar(id: number, clienteId: number, nomeObra: string) {
  return acao(async () => {
    const { orcamento: o } = await buscar(id);
    const nome = z.string().trim().min(1, "Dê um nome para a obra.").max(200).parse(nomeObra);
    return transacao(async (c) => {
      const [obra] = await c("insert into obra (cliente_id, nome) values ($1, $2) returning id", [idZ.parse(clienteId), nome]);
      return inserir(c, { ...o, obra_id: obra.id, tipo: "original", numero: 1, versao: 1 });
    });
  });
}

export async function excluirRascunho(id: number) {
  return acao(async () => {
    await transacao(async (c) => {
      const [o] = await c("delete from orcamento where id = $1 and status = 'rascunho' returning obra_id", [idZ.parse(id)]);
      if (!o) throw new ErroUso("Só dá para excluir rascunho.");
      const [vazia] = await c("delete from obra b where id = $1 and not exists (select 1 from orcamento where obra_id = b.id) returning planta_id", [o.obra_id]);
      if (vazia?.planta_id) await c("delete from arquivo where id = $1", [vazia.planta_id]);
    });
  });
}

export async function aprovar(id: number, inicioCru: string | null) {
  return acao(async () => {
    const { orcamento: o, obra } = await buscar(id);
    if (o.status !== "enviado")
      throw new ErroUso(o.status === "vencido" ? "Este orçamento venceu. Faça uma nova versão para aprovar." : "Só dá para aprovar um orçamento enviado.");
    const inicio = o.tipo === "aditivo" ? obra.inicio! : dataISO.parse(inicioCru);
    const empresa = await lerEmpresa();
    const r = calcular(o.dados, o.margem, o.sinal);
    await transacao(async (c) => {
      await c("select 1 from obra where id = $1 for update", [obra.id]);
      const [ja] = await c("select 1 from orcamento where obra_id = $1 and tipo = $2 and numero = $3 and status = 'aprovado'", [obra.id, o.tipo, o.numero]);
      if (ja) throw new ErroUso("Outra versão deste orçamento já foi aprovada.");
      const [ok] = await c("update orcamento set status = 'aprovado', aprovado_em = $2 where id = $1 and status = 'enviado' returning id", [id, hoje()]);
      if (!ok) throw new ErroUso("Este orçamento não está mais como enviado. Recarregue a página.");
      await c("update obra set status = 'andamento', inicio = $2 where id = $1", [obra.id, inicio]);
      if (r.sinal)
        await c("insert into parcela (obra_id, orcamento_id, descricao, valor, vencimento) values ($1, $2, $3, $4, $5)", [obra.id, id, o.tipo === "aditivo" ? `Sinal do aditivo ${o.numero}` : "Sinal", r.sinal, hoje()]);
      const [{ ordem }] = await c("select coalesce(max(ordem), 0)::int ordem from etapa where obra_id = $1", [obra.id]);
      let n = ordem;
      for (const e of r.etapas.filter(temTrabalho)) {
        const [nova] = await c(
          "insert into etapa (obra_id, orcamento_id, ordem, nome, dias, espera, paralela, pessoas, valor) values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning id",
          [obra.id, id, ++n, e.nome, e.dias, e.espera, e.paralela, e.pessoas, e.valor]);
        if (e.parcela) await c("insert into parcela (obra_id, orcamento_id, etapa_id, descricao, valor) values ($1, $2, $3, $4, $5)", [obra.id, id, nova.id, e.nome, e.parcela]);
      }
      const etapas = await c("select * from etapa where obra_id = $1 order by ordem", [obra.id]);
      const datas = programar(etapas.map((e) => ({ ...e, iniciadaEm: e.iniciada_em, concluidaEm: e.concluida_em }) as any), inicio, calendario(empresa), o.tipo === "aditivo" ? hoje() : undefined);
      for (const [i, e] of etapas.entries())
        if (e.orcamento_id === id) await c("update etapa set previsto_inicio = $2, previsto_fim = $3 where id = $1", [e.id, datas[i].inicio, datas[i].fim]);
    });
    refresh();
    return obra.id;
  });
}

export async function criarAditivo(obraId: number) {
  return acao(async () => {
    const empresa = await lerEmpresa();
    return transacao(async (c) => {
      const [obra] = await c("select * from obra where id = $1 for update", [idZ.parse(obraId)]);
      if (!obra || obra.status === "orcamento") throw new ErroUso("Aditivo só existe depois do orçamento aprovado.");
      const [{ n }] = await c("select coalesce(max(numero), 0)::int + 1 n from orcamento where obra_id = $1 and tipo = 'aditivo'", [obraId]);
      const cadastros = await lerCadastros();
      return inserir(c, { ...empresa, sinal: 0, obra_id: obraId, tipo: "aditivo", numero: n, dados: { medidas: semMedidas(), etapas: [novaEtapa({ nome: "Serviço extra" }, cadastros)] } });
    });
  });
}

import "server-only";
import type { Base, Dados } from "./calculo.ts";
import type { Por } from "./corte.ts";
import { diferenca, hoje, programar, type Calendario } from "./cronograma.ts";
import { q } from "./db.ts";

export type Empresa = {
  nome: string; responsavel: string; documento: string; telefone: string; endereco: string; pix: string;
  logo_id: string | null; margem: number; sinal: number; validade_dias: number; dias_pagamento: number;
  sabado: boolean; feriados: string[]; nao_incluido: string; garantia: string; foro: string; modelo_contrato: string;
};
export type Cliente = { id: number; nome: string; documento: string; whatsapp: string; endereco: string };
export type Funcao = { id: number; nome: string; diaria: number; conferido: boolean };
export type Insumo = { id: number; nome: string; unidade: string; embalagem_nome: string; embalagem_qtd: number; perda: number; preco: number | null };
export type Servico = {
  id: number; nome: string; unidade: string; rendimento: number; conferido: boolean;
  insumos: { id: number; consumo: number; por: Por }[]; equipe: { id: number; pessoas: number }[];
};
export type EtapaModelo = { nome: string; espera: number; paralela: boolean; servicos: { servicoId: number; base: Base; fator: number }[] };
export type Modelo = { id: number; nome: string; etapas: EtapaModelo[] };
export type StatusOrcamento = "rascunho" | "enviado" | "aprovado" | "recusado" | "vencido";
export type Orcamento = {
  id: number; obra_id: number; tipo: "original" | "aditivo"; numero: number; versao: number; status: StatusOrcamento;
  margem: number; sinal: number; validade_dias: number; validade: string | null; nao_incluido: string; observacoes: string;
  dados: Dados; valor: number; revisao: number; enviado_em: string | null; aprovado_em: string | null;
};
export type Obra = {
  id: number; cliente_id: number; nome: string; endereco: string; planta_id: string | null;
  status: "orcamento" | "andamento" | "concluida"; inicio: string | null;
};
export type EtapaObra = {
  id: number; orcamento_id: number; ordem: number; nome: string; dias: number; espera: number; paralela: boolean; pessoas: number;
  valor: number; previsto_inicio: string | null; previsto_fim: string | null; iniciada_em: string | null; concluida_em: string | null;
  atraso: number; atraso_motivo: string; aditivo: boolean; inicio: string; fim: string; fotos: string[];
};
export type Parcela = {
  id: number; etapa_id: number | null; descricao: string; valor: number; vencimento: string | null; cobrada_em: string | null;
  pago: number; pagamentos: { id: number; valor: number; data: string }[];
};

export const lerEmpresa = async () => (await q<Empresa>("select * from empresa where id = 1"))[0];
export const calendario = (e: Empresa): Calendario => ({ sabado: e.sabado, feriados: e.feriados });

export const listarClientes = () => q<Cliente>("select * from cliente order by nome");
export const listarFuncoes = () => q<Funcao>("select * from funcao order by nome");
export const listarInsumos = () => q<Insumo>("select * from insumo order by nome");
export const listarModelos = () => q<Modelo>("select * from modelo order by id");
export const listarServicos = () =>
  q<Servico>(`select s.*,
    coalesce((select json_agg(json_build_object('id', insumo_id, 'consumo', consumo, 'por', por) order by insumo_id) from composicao where servico_id = s.id), '[]') insumos,
    coalesce((select json_agg(json_build_object('id', funcao_id, 'pessoas', pessoas) order by funcao_id) from equipe where servico_id = s.id), '[]') equipe
    from servico s order by s.nome`);

export async function lerCadastros() {
  const [funcoes, insumos, servicos] = await Promise.all([listarFuncoes(), listarInsumos(), listarServicos()]);
  return { funcoes, insumos, servicos };
}

/** O orçamento enviado vence sozinho quando passa da validade. */
export const vencer = () =>
  q("update orcamento set status = 'vencido' where status = 'enviado' and validade < $1", [hoje()]);

export async function lerOrcamento(id: number) {
  if (!Number.isInteger(id)) return null;
  await vencer();
  const [orcamento] = await q<Orcamento>("select * from orcamento where id = $1", [id]);
  if (!orcamento) return null;
  const [obra] = await q<Obra>("select * from obra where id = $1", [orcamento.obra_id]);
  const [cliente] = await q<Cliente>("select * from cliente where id = $1", [obra.cliente_id]);
  return { orcamento, obra, cliente };
}

export type LinhaOrcamento = {
  id: number; obra_id: number; obra: string; cliente: string; tipo: string; numero: number; versao: number;
  status: StatusOrcamento; valor: number; validade: string | null; enviado_em: string | null;
};
/** Só a versão mais nova de cada orçamento. */
export async function listarOrcamentos() {
  await vencer();
  return q<LinhaOrcamento>(`select * from (
    select distinct on (o.obra_id, o.tipo, o.numero) o.id, o.obra_id, b.nome obra, c.nome cliente, o.tipo, o.numero, o.versao,
      o.status, o.valor, o.validade, o.enviado_em
    from orcamento o join obra b on b.id = o.obra_id join cliente c on c.id = b.cliente_id
    order by o.obra_id, o.tipo, o.numero, o.versao desc) t order by id desc`);
}

export type Versao = Pick<Orcamento, "id" | "tipo" | "numero" | "versao" | "status" | "valor">;
export const listarVersoes = (obraId: number) =>
  q<Versao>("select id, tipo, numero, versao, status, valor from orcamento where obra_id = $1 order by tipo desc, numero, versao", [obraId]);

export async function lerObra(id: number) {
  if (!Number.isInteger(id)) return null;
  const [obra] = await q<Obra>("select * from obra where id = $1", [id]);
  if (!obra) return null;
  const empresa = await lerEmpresa();
  const [[cliente], linhas, parcelas, versoes] = await Promise.all([
    q<Cliente>("select * from cliente where id = $1", [obra.cliente_id]),
    q<EtapaObra>(`select e.*, o.tipo = 'aditivo' aditivo,
      coalesce((select json_agg(arquivo_id order by id) from foto where etapa_id = e.id), '[]') fotos
      from etapa e join orcamento o on o.id = e.orcamento_id where e.obra_id = $1 order by ordem`, [id]),
    q<Parcela>(`select p.*, coalesce((select sum(valor) from pagamento where parcela_id = p.id), 0) pago,
      coalesce((select json_agg(json_build_object('id', id, 'valor', valor, 'data', data) order by id) from pagamento where parcela_id = p.id), '[]') pagamentos
      from parcela p left join etapa e on e.id = p.etapa_id where p.obra_id = $1 order by e.ordem nulls first, p.id`, [id]),
    listarVersoes(id),
  ]);
  const datas = obra.inicio
    ? programar(linhas.map((e) => ({ ...e, iniciadaEm: e.iniciada_em, concluidaEm: e.concluida_em })), obra.inicio, calendario(empresa), hoje())
    : [];
  const etapas = linhas.map((e, i) => ({ ...e, ...datas[i] }));
  const ultimo = (ds: (string | null)[]) => ds.reduce<string>((m, d) => (d && d > m ? d : m), "");
  const fim = ultimo(etapas.map((e) => e.fim));
  const previsto = ultimo(etapas.map((e) => e.previsto_fim));
  return {
    obra, cliente, empresa, etapas, parcelas, versoes, fim,
    atraso: fim && previsto ? Math.max(0, diferenca(previsto, fim)) : 0,
  };
}
export type ObraCompleta = NonNullable<Awaited<ReturnType<typeof lerObra>>>;

export async function listarObras() {
  const ids = await q<{ id: number }>("select id from obra where status <> 'orcamento' order by status, id desc");
  return Promise.all(ids.map(async ({ id }) => {
    const o = (await lerObra(id))!;
    const soma = (ps: Parcela[]) => ps.reduce((s, p) => s + p.valor - p.pago, 0);
    return {
      id, nome: o.obra.nome, status: o.obra.status, cliente: o.cliente.nome, fim: o.fim, atraso: o.atraso,
      atual: (o.etapas.find((e) => e.iniciada_em && !e.concluida_em) ?? o.etapas.find((e) => !e.concluida_em))?.nome ?? "Todas concluídas",
      feitas: o.etapas.filter((e) => e.concluida_em).length,
      total: o.etapas.length,
      cobrar: soma(o.parcelas.filter((p) => p.vencimento)),
      saldo: soma(o.parcelas),
    };
  }));
}
export type LinhaObra = Awaited<ReturnType<typeof listarObras>>[number];

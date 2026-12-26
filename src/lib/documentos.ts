import "server-only";
import { randomBytes } from "node:crypto";
import { headers } from "next/headers";
import type { Consulta } from "./db.ts";
import { gerarPdf, type Tipo } from "./pdf.ts";

const LINK_DIAS = Number(process.env.LINK_DIAS) || 30;

export async function enderecoPublico() {
  const fixo = process.env.APP_URL || process.env.RENDER_EXTERNAL_URL;
  if (fixo) return fixo.replace(/\/$/, "");
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
}

/** Guarda o PDF como foi enviado e devolve o código do link. */
export async function guardarPdf(
  q: Consulta, orcamentoId: number, tipo: Tipo, pdf: Awaited<ReturnType<typeof gerarPdf>>, etapaId: number | null = null,
) {
  const [a] = await q("insert into arquivo (nome, mime, conteudo) values ($1, 'application/pdf', $2) returning id", [pdf.nome, pdf.conteudo]);
  const codigo = randomBytes(18).toString("base64url");
  await q(
    `insert into documento (orcamento_id, etapa_id, tipo, versao, arquivo_id, codigo, expira)
     values ($1, $2, $3, (select count(*) + 1 from documento where orcamento_id = $1 and tipo = $3 and etapa_id is not distinct from $2), $4, $5, now() + make_interval(days => $6))`,
    [orcamentoId, etapaId, tipo, a.id, codigo, LINK_DIAS],
  );
  return codigo;
}

export const linkPdf = async (codigo: string) => `${await enderecoPublico()}/p/${codigo}`;

import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { TelaObra } from "@/componentes/tela-obra";
import { calcular, planoEquipe, type GrupoEquipe } from "@/lib/calculo";
import { lerObra, lerOrcamento } from "@/lib/consultas";
import { hoje } from "@/lib/cronograma";
import { data } from "@/lib/formato";
import { exigirLogin } from "@/lib/sessao";

export const metadata: Metadata = { title: "Obra" };

export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
  await exigirLogin();
  const o = await lerObra(Number((await params).id));
  if (!o) notFound();
  if (o.obra.status === "orcamento") redirect(`/orcamentos/${o.versoes.at(-1)!.id}`);
  // As etapas da obra nasceram, em ordem, das etapas com trabalho de cada orçamento aprovado.
  const equipe: GrupoEquipe[] = [];
  for (const v of o.versoes.filter((x) => x.status === "aprovado")) {
    const { orcamento: x } = (await lerOrcamento(v.id))!;
    const etapas = o.etapas.filter((e) => e.orcamento_id === v.id);
    planoEquipe(x.dados, calcular(x.dados, x.margem, x.sinal)).forEach((g, n) => {
      const e = etapas[n];
      if (e) equipe.push({ ...g, nome: e.aditivo ? `${e.nome} (aditivo)` : e.nome, quando: e.concluida_em ? "concluída" : `${data(e.inicio)} a ${data(e.fim)}` });
    });
  }
  return <TelaObra o={o} hoje={hoje()} equipe={equipe} />;
}

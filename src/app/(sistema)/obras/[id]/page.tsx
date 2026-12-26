import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { TelaObra } from "@/componentes/tela-obra";
import { lerObra } from "@/lib/consultas";
import { hoje } from "@/lib/cronograma";
import { exigirLogin } from "@/lib/sessao";

export const metadata: Metadata = { title: "Obra" };

export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
  await exigirLogin();
  const o = await lerObra(Number((await params).id));
  if (!o) notFound();
  if (o.obra.status === "orcamento") redirect(`/orcamentos/${o.versoes.at(-1)!.id}`);
  return <TelaObra o={o} hoje={hoje()} />;
}

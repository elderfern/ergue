import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Editor } from "@/componentes/editor";
import { OrcamentoFechado } from "@/componentes/orcamento-fechado";
import { lerCadastros, lerOrcamento, listarClientes, listarModelos, listarVersoes } from "@/lib/consultas";
import { hoje } from "@/lib/cronograma";
import { q } from "@/lib/db";
import { exigirLogin } from "@/lib/sessao";

export const metadata: Metadata = { title: "Orçamento" };

export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
  await exigirLogin();
  const lido = await lerOrcamento(Number((await params).id));
  if (!lido) notFound();
  const { orcamento, obra, cliente } = lido;
  if (orcamento.status === "rascunho") {
    const [cadastros, modelos, planta] = await Promise.all([lerCadastros(), listarModelos(), q("select id, mime from arquivo where id = $1", [obra.planta_id])]);
    return <Editor key={orcamento.id} orcamento={orcamento} obra={obra} cliente={cliente} cadastros={cadastros} modelos={modelos} planta={planta[0] ?? null} />;
  }
  const [versoes, clientes] = await Promise.all([listarVersoes(obra.id), listarClientes()]);
  return <OrcamentoFechado orcamento={orcamento} obra={obra} cliente={cliente} versoes={versoes} clientes={clientes} hoje={hoje()} />;
}

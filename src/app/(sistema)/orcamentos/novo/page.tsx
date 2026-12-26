import type { Metadata } from "next";
import { NovoOrcamento } from "@/componentes/novo-orcamento";
import { listarClientes, listarModelos } from "@/lib/consultas";
import { exigirLogin } from "@/lib/sessao";

export const metadata: Metadata = { title: "Novo orçamento" };

export default async function Pagina() {
  await exigirLogin();
  const [clientes, modelos] = await Promise.all([listarClientes(), listarModelos()]);
  return <NovoOrcamento clientes={clientes} modelos={modelos} />;
}

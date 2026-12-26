import type { Metadata } from "next";
import { FormEmpresa } from "@/componentes/form-empresa";
import { lerEmpresa } from "@/lib/consultas";
import { exigirLogin } from "@/lib/sessao";

export const metadata: Metadata = { title: "Empresa" };

export default async function Pagina() {
  await exigirLogin();
  return <FormEmpresa empresa={await lerEmpresa()} />;
}

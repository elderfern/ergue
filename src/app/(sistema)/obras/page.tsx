import type { Metadata } from "next";
import { ListaObras } from "@/componentes/listas";
import { listarObras } from "@/lib/consultas";
import { exigirLogin } from "@/lib/sessao";

export const metadata: Metadata = { title: "Obras" };

export default async function Pagina() {
  await exigirLogin();
  const obras = await listarObras();
  return (
    <>
      <div className="topo"><h1>Obras</h1></div>
      <section className="painel">{obras.length ? <ListaObras obras={obras} /> : <p className="vazio">Nenhuma obra ainda. Quando um cliente aprovar o orçamento, a obra aparece aqui.</p>}</section>
    </>
  );
}

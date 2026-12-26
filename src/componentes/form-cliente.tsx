"use client";
import { useState } from "react";
import { salvarCliente } from "@/app/acoes/cadastros";
import type { Cliente } from "@/lib/consultas";
import { documento, telefone } from "@/lib/formato";
import { Campo, usarAcao } from "./base";

export function FormCliente({ cliente, salvo }: { cliente?: Cliente; salvo: (id: number) => void }) {
  const [d, setD] = useState({
    id: cliente?.id, nome: cliente?.nome ?? "", documento: cliente?.documento ? documento(cliente.documento) : "",
    whatsapp: cliente ? telefone(cliente.whatsapp) : "", endereco: cliente?.endereco ?? "",
  });
  const { ocupado, aviso, rodar } = usarAcao();
  const campo = (k: "nome" | "documento" | "whatsapp" | "endereco") => ({ value: d[k], onChange: (e: { target: { value: string } }) => setD({ ...d, [k]: e.target.value }) });
  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); rodar(() => salvarCliente(d), salvo); }}>
      <Campo rotulo="Nome"><input required {...campo("nome")} /></Campo>
      <div className="grade">
        <Campo rotulo="WhatsApp com DDD"><input required inputMode="tel" placeholder="(11) 98765-4321" {...campo("whatsapp")} /></Campo>
        <Campo rotulo="CPF ou CNPJ" dica="Só é obrigatório para gerar o contrato."><input {...campo("documento")} /></Campo>
      </div>
      <Campo rotulo="Endereço"><input {...campo("endereco")} /></Campo>
      {aviso}
      <div><button className="botao forte" disabled={ocupado}>Salvar cliente</button></div>
    </form>
  );
}

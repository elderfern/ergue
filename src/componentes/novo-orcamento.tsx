"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { criarOrcamento } from "@/app/acoes/orcamentos";
import type { Cliente, Modelo } from "@/lib/consultas";
import { Arquivo, Campo, Janela, PLANTA, usarAcao } from "./base";
import { FormCliente } from "./form-cliente";

export function NovoOrcamento({ clientes, modelos }: { clientes: Cliente[]; modelos: Modelo[] }) {
  const router = useRouter();
  const [passo, setPasso] = useState(1);
  const [novo, setNovo] = useState(false);
  const [d, setD] = useState({ clienteId: 0, obra: "", endereco: "", plantaId: null as string | null, modeloId: modelos[0]?.id ?? 0 });
  const { ocupado, aviso, rodar } = usarAcao();
  const cliente = clientes.find((c) => c.id === d.clienteId);
  return (
    <div className="larga">
      <div className="topo"><h1>Novo orçamento</h1></div>
      <ol className="passos">
        <li>{passo === 1 ? <span aria-current="step">1. Cliente e obra</span> : <button onClick={() => setPasso(1)}>1. Cliente e obra</button>}</li>
        <li><span aria-current={passo === 2 ? "step" : undefined}>2. Modelo</span></li><li><span>3. Medidas</span></li><li><span>4. Conferência</span></li>
      </ol>
      {passo === 1 && (
        <form className="painel form" onSubmit={(e) => { e.preventDefault(); setPasso(2); }}>
          <div className="linha fim">
            <div style={{ flex: "1 1 18rem" }}>
              <Campo rotulo="Cliente">
                <select required value={d.clienteId || ""} onChange={(e) => setD({ ...d, clienteId: Number(e.target.value) })}>
                  <option value="">Escolha o cliente</option>{clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
              </Campo>
            </div>
            <button type="button" className="botao" onClick={() => setNovo(true)}>Cadastrar cliente</button>
          </div>
          <Campo rotulo="Nome da obra"><input required value={d.obra} placeholder="Casa da Rua das Flores" onChange={(e) => setD({ ...d, obra: e.target.value })} /></Campo>
          <Campo rotulo="Endereço da obra" dica={cliente?.endereco && `Em branco, usa o do cliente: ${cliente.endereco}`}><input value={d.endereco} onChange={(e) => setD({ ...d, endereco: e.target.value })} /></Campo>
          <div className="linha"><Arquivo rotulo={d.plantaId ? "Trocar planta" : "Anexar planta"} aceita={PLANTA} enviado={(id) => setD((x) => ({ ...x, plantaId: id }))} /><span className="fraco">{d.plantaId ? "Planta anexada." : "PDF ou foto. Pode anexar depois."}</span></div>
          <div><button className="botao forte">Continuar</button></div>
        </form>
      )}
      {passo === 2 && (
        <form className="painel form" onSubmit={(e) => { e.preventDefault(); rodar(() => criarOrcamento(d), (id) => router.push(`/orcamentos/${id}`)); }}>
          {modelos.map((m) => (
            <label key={m.id} className="marcar" style={{ alignItems: "flex-start" }}>
              <input type="radio" name="modelo" checked={d.modeloId === m.id} onChange={() => setD({ ...d, modeloId: m.id })} style={{ marginTop: 4 }} />
              <span><b>{m.nome}</b><br /><span className="fraco">{m.etapas.map((e) => e.nome).join(", ")}</span></span>
            </label>
          ))}
          {aviso}
          <div><button className="botao forte" disabled={ocupado}>Continuar para as medidas</button></div>
        </form>
      )}
      {novo && <Janela titulo="Cadastrar cliente" fechar={() => setNovo(false)}><FormCliente salvo={(id) => { setD({ ...d, clienteId: id }); setNovo(false); }} /></Janela>}
    </div>
  );
}

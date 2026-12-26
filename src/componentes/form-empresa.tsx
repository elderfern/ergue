"use client";
import { useState } from "react";
import { salvarEmpresa } from "@/app/acoes/cadastros";
import { trocarSenha } from "@/app/acoes/conta";
import type { Empresa } from "@/lib/consultas";
import { data, documento, telefone } from "@/lib/formato";
import { Arquivo, Campo, IMAGEM, Marcar, Numero, usarAcao } from "./base";

export function FormEmpresa({ empresa }: { empresa: Empresa }) {
  const [d, setD] = useState({ ...empresa, documento: empresa.documento && documento(empresa.documento), telefone: empresa.telefone && telefone(empresa.telefone) });
  const [feriados, setFeriados] = useState(empresa.feriados.map(data).join("\n"));
  const [salvo, setSalvo] = useState(false);
  const { ocupado, aviso, rodar, setErro } = usarAcao();
  const mudar = (p: Partial<Empresa>) => { setD((x) => ({ ...x, ...p })); setSalvo(false); };
  const texto = (k: "nome" | "responsavel" | "documento" | "telefone" | "endereco" | "pix" | "garantia" | "foro" | "nao_incluido" | "modelo_contrato") => ({ value: d[k], onChange: (e: { target: { value: string } }) => mudar({ [k]: e.target.value }) });
  function salvar() {
    const datas = feriados.split(/[\s,;]+/).filter(Boolean);
    const errada = datas.find((x) => !/^\d{2}\/\d{2}\/\d{4}$/.test(x) || Number.isNaN(Date.parse(x.split("/").reverse().join("-"))));
    if (errada) return setErro(`O feriado “${errada}” não é uma data. Escreva como 24/06/2027.`);
    rodar(() => salvarEmpresa({ ...d, feriados: datas.map((x) => x.split("/").reverse().join("-")) }), () => setSalvo(true));
  }
  return (
    <div className="pilha larga">
      <h1>Empresa</h1>
      <form className="pilha" onSubmit={(e) => { e.preventDefault(); salvar(); }}>
        <section className="painel"><h2>Dados que aparecem nos PDFs</h2><div className="form">
          <div className="linha">{d.logo_id && <img src={`/api/arquivo/${d.logo_id}`} alt="Logo" style={{ maxHeight: "5rem", maxWidth: "14rem" }} />}<Arquivo rotulo={d.logo_id ? "Trocar logo" : "Enviar logo"} aceita={IMAGEM} enviado={(id) => mudar({ logo_id: id })} />{d.logo_id ? <button type="button" className="link perigo" onClick={() => mudar({ logo_id: null })}>Tirar logo</button> : <span className="fraco">Os PDFs já usam a logo da Ergue. Envie outra só se quiser trocar.</span>}</div>
          <div className="grade"><Campo rotulo="Nome da empresa"><input required {...texto("nome")} /></Campo><Campo rotulo="Responsável"><input {...texto("responsavel")} /></Campo><Campo rotulo="CNPJ ou CPF"><input {...texto("documento")} /></Campo></div>
          <div className="grade"><Campo rotulo="Telefone com DDD"><input inputMode="tel" {...texto("telefone")} /></Campo><Campo rotulo="Chave Pix"><input {...texto("pix")} /></Campo></div>
          <Campo rotulo="Endereço"><input {...texto("endereco")} /></Campo></div></section>
        <section className="painel"><h2>Orçamento novo já começa com</h2><div className="form">
          <div className="grade"><Campo rotulo="Seu lucro" dica="em cima do que paga à equipe"><Numero valor={d.margem} mudar={(v) => mudar({ margem: v ?? 0 })} sufixo="%" /></Campo><Campo rotulo="Sinal"><Numero valor={d.sinal} mudar={(v) => mudar({ sinal: v ?? 0 })} sufixo="%" /></Campo><Campo rotulo="Validade"><Numero inteiro valor={d.validade_dias} mudar={(v) => mudar({ validade_dias: v ?? 0 })} sufixo="dias" /></Campo></div>
          <Campo rotulo="O que não está incluído"><textarea {...texto("nao_incluido")} /></Campo></div></section>
        <section className="painel"><h2>Dias de trabalho</h2><div className="form">
          <Marcar valor={d.sabado} mudar={(v) => mudar({ sabado: v })}>A equipe trabalha aos sábados</Marcar>
          <Campo rotulo="Feriados da cidade e do estado" dica="Um por linha, como 24/06/2027. Os nacionais já estão no sistema. Carnaval e Corpus Christi não são feriado nacional: inclua aqui se a equipe para."><textarea value={feriados} onChange={(e) => { setFeriados(e.target.value); setSalvo(false); }} /></Campo></div></section>
        <section className="painel"><h2>Contrato</h2><div className="form">
          <p className="aviso">Peça para um advogado revisar este modelo antes do primeiro contrato.</p>
          <div className="grade"><Campo rotulo="Prazo para pagar depois da etapa"><Numero inteiro valor={d.dias_pagamento} mudar={(v) => mudar({ dias_pagamento: v ?? 0 })} sufixo="dias" /></Campo><Campo rotulo="Garantia dos serviços" dica="O prazo que o advogado orientar."><input {...texto("garantia")} /></Campo><Campo rotulo="Cidade do foro"><input {...texto("foro")} /></Campo></div>
          <Campo rotulo="Modelo de contrato" dica="O que está entre {{chaves}} o sistema preenche. Linha que começa com ## vira título."><textarea style={{ minHeight: "28rem" }} {...texto("modelo_contrato")} /></Campo></div></section>
        {aviso}
        <div className="linha"><button className="botao forte" disabled={ocupado}>Salvar empresa</button>{salvo && <span role="status">Salvo.</span>}</div>
      </form>
      <Senha />
    </div>
  );
}

function Senha() {
  const [d, setD] = useState({ atual: "", nova: "" });
  const [ok, setOk] = useState(false);
  const { ocupado, aviso, rodar } = usarAcao();
  return (
    <section className="painel"><h2>Trocar senha</h2><form className="form" onSubmit={(e) => { e.preventDefault(); setOk(false); rodar(() => trocarSenha(d.atual, d.nova), () => { setOk(true); setD({ atual: "", nova: "" }); }); }}>
      <div className="grade"><Campo rotulo="Senha atual"><input type="password" required autoComplete="current-password" value={d.atual} onChange={(e) => setD({ ...d, atual: e.target.value })} /></Campo><Campo rotulo="Senha nova"><input type="password" required minLength={8} autoComplete="new-password" value={d.nova} onChange={(e) => setD({ ...d, nova: e.target.value })} /></Campo></div>
      {aviso}<div className="linha"><button className="botao" disabled={ocupado}>Trocar senha</button>{ok && <span role="status">Senha trocada.</span>}</div></form></section>
  );
}

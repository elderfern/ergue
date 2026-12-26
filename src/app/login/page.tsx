"use client";
import { useActionState } from "react";
import { entrar } from "../acoes/conta";

export default function Login() {
  const [erro, enviar, enviando] = useActionState(entrar, null);
  return (
    <div className="entrada">
      <form action={enviar} className="form">
        <h1><img src="/logo/logo.svg" alt="Ergue" /></h1>
        <label className="campo"><span>E-mail</span><input name="email" type="email" required autoComplete="username" autoFocus /></label>
        <label className="campo"><span>Senha</span><input name="senha" type="password" required autoComplete="current-password" /></label>
        {erro && <p className="aviso erro" role="alert">{erro}</p>}
        <button className="botao forte" disabled={enviando}>{enviando ? "Entrando…" : "Entrar"}</button>
      </form>
    </div>
  );
}

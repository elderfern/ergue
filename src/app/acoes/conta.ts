"use server";
import { redirect } from "next/navigation";
import { acao } from "@/lib/acao";
import { q } from "@/lib/db";
import { ErroUso } from "@/lib/erro";
import { cifrar, confere } from "@/lib/senha";
import { abrirSessao, exigirLogin, fecharSessao } from "@/lib/sessao";

// Freio contra tentativa e erro. Fica na memória: o sistema roda em um processo só.
const falhas = { n: 0, ate: 0 };

export async function entrar(_: string | null, form: FormData): Promise<string | null> {
  if (Date.now() < falhas.ate) return "Muitas tentativas. Espere 5 minutos e tente de novo.";
  const [u] = await q("select id, senha from usuario where email = $1", [String(form.get("email")).trim().toLowerCase()]);
  // Confere mesmo sem usuário, para o tempo de resposta não revelar quais e-mails existem.
  const certa = await confere(String(form.get("senha")), u?.senha ?? `${"0".repeat(32)}:${"0".repeat(128)}`);
  if (!u || !certa) {
    if (++falhas.n >= 8) Object.assign(falhas, { n: 0, ate: Date.now() + 5 * 60000 });
    return "E-mail ou senha não conferem.";
  }
  falhas.n = 0;
  await abrirSessao(u.id);
  redirect("/");
}

export async function sair() {
  await fecharSessao();
  redirect("/login");
}

export async function trocarSenha(atual: string, nova: string) {
  return acao(async () => {
    const id = await exigirLogin();
    const [u] = await q("select senha from usuario where id = $1", [id]);
    if (!(await confere(atual, u.senha))) throw new ErroUso("A senha atual não confere.");
    if (nova.length < 8) throw new ErroUso("A senha nova precisa de 8 letras ou números, no mínimo.");
    await q("update usuario set senha = $1 where id = $2", [await cifrar(nova), id]);
    await q("delete from sessao where usuario_id = $1", [id]);
    await abrirSessao(id);
  });
}

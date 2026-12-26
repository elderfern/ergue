import "server-only";
import { ZodError } from "zod";
import { ErroUso } from "./erro.ts";
import { exigirLogin } from "./sessao.ts";

export type Resposta<T = void> = { ok: true; dados: T } | { ok: false; erro: string };

export async function acao<T>(fn: () => Promise<T>): Promise<Resposta<T>> {
  await exigirLogin();
  try {
    return { ok: true, dados: await fn() };
  } catch (e) {
    if (e instanceof ErroUso) return { ok: false, erro: e.message };
    if (e instanceof ZodError) {
      const i = e.issues[0];
      return { ok: false, erro: i.code === "custom" || /[.!]$/.test(i.message) ? i.message : `Confira o campo ${i.path.join(" › ")}.` };
    }
    console.error(e);
    return { ok: false, erro: "Não deu certo agora. Tente de novo em alguns instantes." };
  }
}

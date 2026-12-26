import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { q } from "./db.ts";

const COOKIE = "ergue_sessao";
const DIAS = 30;
const hash = (c: string) => createHash("sha256").update(c).digest("hex");

export async function abrirSessao(usuarioId: number) {
  const codigo = randomBytes(32).toString("base64url");
  await q("delete from sessao where expira < now()");
  await q("insert into sessao values ($1, $2, now() + make_interval(days => $3))", [hash(codigo), usuarioId, DIAS]);
  const h = await headers();
  const https = (h.get("x-forwarded-proto") ?? "").startsWith("https") || (process.env.APP_URL ?? "").startsWith("https");
  (await cookies()).set(COOKIE, codigo, { httpOnly: true, sameSite: "lax", secure: https, path: "/", maxAge: DIAS * 86400 });
}

export async function fecharSessao() {
  const jar = await cookies();
  const codigo = jar.get(COOKIE)?.value;
  if (codigo) await q("delete from sessao where codigo = $1", [hash(codigo)]);
  jar.delete(COOKIE);
}

export const usuarioAtual = cache(async (): Promise<number | null> => {
  const codigo = (await cookies()).get(COOKIE)?.value;
  if (!codigo) return null;
  const [s] = await q("select usuario_id from sessao where codigo = $1 and expira > now()", [hash(codigo)]);
  return s?.usuario_id ?? null;
});

/** Toda página e toda ação chama isto antes de tocar no banco. */
export async function exigirLogin() {
  const id = await usuarioAtual();
  if (!id) redirect("/login");
  return id;
}

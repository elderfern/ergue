// Cria ou atualiza as tabelas. Na primeira vez, grava os cadastros de exemplo e o login.
import { readFileSync, readdirSync } from "node:fs";
import { cifrar } from "../src/lib/senha.ts";
import { cliente } from "./conexao.ts";
import { semear, semearSerralheria } from "./exemplos.ts";

await cliente.query("create table if not exists migracao (nome text primary key)");
const feitas = new Set((await cliente.query("select nome from migracao")).rows.map((r) => r.nome));
const pasta = new URL("../db/", import.meta.url);
for (const nome of readdirSync(pasta).filter((n) => n.endsWith(".sql")).sort()) {
  if (feitas.has(nome)) continue;
  await cliente.query("begin");
  await cliente.query(readFileSync(new URL(nome, pasta), "utf8"));
  await cliente.query("insert into migracao values ($1)", [nome]);
  await cliente.query("commit");
  console.log("Aplicada:", nome);
}

if (!(await cliente.query("select 1 from empresa")).rowCount) {
  await cliente.query("begin");
  await semear(cliente, readFileSync(new URL("contrato.txt", pasta), "utf8"));
  await cliente.query("commit");
  console.log("Cadastros de exemplo gravados.");
}

if (!feitas.has("exemplos-serralheria")) {
  await cliente.query("begin");
  await semearSerralheria(cliente);
  await cliente.query("insert into migracao values ('exemplos-serralheria')");
  await cliente.query("commit");
  console.log("Serviços de serralheria gravados.");
}

if (!(await cliente.query("select 1 from usuario")).rowCount) {
  const { ADMIN_EMAIL, ADMIN_SENHA } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_SENHA || ADMIN_SENHA.length < 8)
    throw new Error("Defina ADMIN_EMAIL e ADMIN_SENHA (8 letras ou mais) para criar o login.");
  await cliente.query("insert into usuario (email, senha) values ($1, $2)", [
    ADMIN_EMAIL.trim().toLowerCase(),
    await cifrar(ADMIN_SENHA),
  ]);
  console.log("Login criado para", ADMIN_EMAIL);
}
await cliente.end();

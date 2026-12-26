// Modo de teste no próprio computador: sobe um banco só para isso, em dados-teste/, e o sistema.
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import EmbeddedPostgres from "embedded-postgres";

const PORTA_BANCO = 5599;
const { env } = process;
const chrome = [
  env.CHROMIUM_PATH,
  ...[env.PROGRAMFILES, env["PROGRAMFILES(X86)"], env.LOCALAPPDATA].flatMap((p) =>
    p ? [`${p}\\Google\\Chrome\\Application\\chrome.exe`, `${p}\\Microsoft\\Edge\\Application\\msedge.exe`] : []),
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser",
].find((c) => c && existsSync(c));
if (!chrome) console.log("Aviso: não achei o Chrome nem o Edge. O sistema abre, mas os PDFs não vão funcionar.");

const pasta = resolve("dados-teste");
const banco = new EmbeddedPostgres({
  databaseDir: pasta, port: PORTA_BANCO, user: "ergue", password: "teste", persistent: true,
  initdbFlags: ["--encoding=UTF8", "--locale=C"], onLog: () => {}, onError: () => {},
});
const nova = !existsSync(resolve(pasta, "PG_VERSION"));
if (nova) await banco.initialise();
await banco.start();
if (nova) await banco.createDatabase("ergue");

let sistema: ChildProcess | undefined;
let saindo = false;
async function sair(codigo: number) {
  if (saindo) return;
  saindo = true;
  sistema?.kill();
  await banco.stop();
  process.exit(codigo);
}
process.on("SIGINT", () => sair(0));
process.on("SIGTERM", () => sair(0));

const ambiente = {
  ...env,
  DATABASE_URL: `postgres://ergue:teste@localhost:${PORTA_BANCO}/ergue`,
  APP_URL: "http://localhost:3000",
  ADMIN_EMAIL: "teste@ergue.com", ADMIN_SENHA: "ergue-teste",
  CHROMIUM_PATH: chrome ?? "",
};
const rodar = (...args: string[]) => spawnSync(process.execPath, args, { env: ambiente, stdio: "inherit" }).status === 0;
const next = "node_modules/next/dist/bin/next";
if (!rodar("scripts/migrar.ts") || !rodar(next, "build")) await sair(1);

console.log("\n  Abra no navegador:  http://localhost:3000\n  E-mail: teste@ergue.com   Senha: ergue-teste\n  Para parar: Ctrl+C\n");
// Só este computador acessa: a senha de teste é pública.
sistema = spawn(process.execPath, [next, "start", "-H", "127.0.0.1"], { env: ambiente, stdio: "inherit" });
sistema.on("exit", (c) => sair(c ?? 0));

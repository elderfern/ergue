// Troca a senha de quem esqueceu: NOVA_SENHA=... npm run senha
import { cifrar } from "../src/lib/senha.ts";
import { cliente } from "./conexao.ts";

const nova = process.env.NOVA_SENHA ?? "";
if (nova.length < 8) throw new Error("Defina NOVA_SENHA com 8 letras ou mais.");
await cliente.query("update usuario set senha = $1", [await cifrar(nova)]);
await cliente.query("delete from sessao");
await cliente.end();
console.log("Senha trocada.");

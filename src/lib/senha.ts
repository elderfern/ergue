import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const derivar = promisify(scrypt) as (senha: string, sal: string, n: number) => Promise<Buffer>;

export async function cifrar(senha: string) {
  const sal = randomBytes(16).toString("hex");
  return `${sal}:${(await derivar(senha, sal, 64)).toString("hex")}`;
}

export async function confere(senha: string, guardada: string) {
  const [sal, hash] = guardada.split(":");
  return timingSafeEqual(await derivar(senha, sal, 64), Buffer.from(hash, "hex"));
}

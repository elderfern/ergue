import { existsSync } from "node:fs";
import pg from "pg";

if (existsSync(".env")) process.loadEnvFile(".env");
if (!process.env.DATABASE_URL) throw new Error("Defina DATABASE_URL (veja .env.exemplo).");

export const cliente = new pg.Client({ connectionString: process.env.DATABASE_URL });
await cliente.connect();

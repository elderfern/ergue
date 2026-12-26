import "server-only";
import pg from "pg";

pg.types.setTypeParser(1082, (v) => v); // date fica como "AAAA-MM-DD"
pg.types.setTypeParser(20, Number);
pg.types.setTypeParser(1700, Number);

const g = globalThis as { ergueBanco?: pg.Pool };
function banco() {
  if (!g.ergueBanco) {
    g.ergueBanco = new pg.Pool({ connectionString: process.env.DATABASE_URL });
    // Sem isto, um reinício do banco derruba o sistema junto.
    g.ergueBanco.on("error", (e) => console.error("Conexão com o banco caiu:", e.message));
  }
  return g.ergueBanco;
}

export type Consulta = <T = any>(sql: string, valores?: unknown[]) => Promise<T[]>;

export const q: Consulta = async (sql, valores) => (await banco().query(sql, valores)).rows as any;

export async function transacao<T>(fn: (q: Consulta) => Promise<T>): Promise<T> {
  const c = await banco().connect();
  try {
    await c.query("begin");
    const r = await fn(async (sql, v) => (await c.query(sql, v)).rows as any);
    await c.query("commit");
    return r;
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

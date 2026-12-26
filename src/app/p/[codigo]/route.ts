import { q } from "@/lib/db";
import { arquivoHttp, pagina } from "@/lib/resposta";

/** Link público que vai no WhatsApp: código longo e com prazo. */
export async function GET(_: Request, { params }: { params: Promise<{ codigo: string }> }) {
  const [a] = await q("select a.* from documento d join arquivo a on a.id = d.arquivo_id where d.codigo = $1 and d.expira > now()", [(await params).codigo]);
  const r = a ? arquivoHttp(a, "private, no-store") : pagina("Este link venceu ou não existe. Peça um novo para a Ergue pelo WhatsApp.", 404);
  r.headers.set("X-Robots-Tag", "noindex");
  return r;
}

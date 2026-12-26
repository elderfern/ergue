import { q } from "@/lib/db";
import { arquivoHttp, pagina } from "@/lib/resposta";
import { usuarioAtual } from "@/lib/sessao";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await usuarioAtual())) return pagina("Entre no sistema para ver este arquivo.", 401);
  const [a] = await q("select * from arquivo where id::text = $1", [(await params).id]);
  return a ? arquivoHttp(a) : pagina("Arquivo não encontrado.", 404);
}

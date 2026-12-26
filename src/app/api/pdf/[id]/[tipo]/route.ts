import { ErroUso } from "@/lib/erro";
import { gerarPdf, TITULOS, type Tipo } from "@/lib/pdf";
import { arquivoHttp, pagina } from "@/lib/resposta";
import { usuarioAtual } from "@/lib/sessao";

/** Prévia do PDF para o Kleber conferir. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string; tipo: string }> }) {
  if (!(await usuarioAtual())) return pagina("Entre no sistema para ver este documento.", 401);
  const { id, tipo } = await params;
  if (!(tipo in TITULOS) || tipo === "fotos") return pagina("Documento não encontrado.", 404);
  try {
    return arquivoHttp({ ...(await gerarPdf(Number(id), tipo as Tipo)), mime: "application/pdf" }, "no-store");
  } catch (e) {
    if (e instanceof ErroUso) return pagina(e.message, 422);
    console.error(e);
    return pagina("Não deu para gerar o PDF agora. Tente de novo em alguns instantes.", 500);
  }
}

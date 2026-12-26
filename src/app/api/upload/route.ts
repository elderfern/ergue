import { q } from "@/lib/db";
import { usuarioAtual } from "@/lib/sessao";

const LIMITE = 20 * 1024 * 1024;

/** O tipo vem do conteúdo do arquivo, não do nome. */
function tipo(b: Buffer) {
  if (b.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  if (b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "image/jpeg";
  if (b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return "image/png";
  if (b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  return null;
}

export async function POST(req: Request) {
  const erro = (texto: string, status = 400) => Response.json({ erro: texto }, { status });
  if (!(await usuarioAtual())) return erro("Entre de novo para enviar arquivos.", 401);
  if (Number(req.headers.get("content-length")) > LIMITE + 100000) return erro("O arquivo passa de 20 MB.", 413);
  const f = (await req.formData()).get("arquivo");
  if (!(f instanceof File)) return erro("Escolha um arquivo.");
  if (f.size > LIMITE) return erro("O arquivo passa de 20 MB.", 413);
  const conteudo = Buffer.from(await f.arrayBuffer());
  const mime = tipo(conteudo);
  if (!mime) return erro("Use PDF, JPG, PNG ou WebP. Foto de iPhone em HEIC precisa ser convertida para JPG.");
  const [a] = await q("insert into arquivo (nome, mime, conteudo) values ($1, $2, $3) returning id", [f.name.slice(0, 200), mime, conteudo]);
  return Response.json({ id: a.id, mime });
}

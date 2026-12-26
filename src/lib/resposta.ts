export const arquivoHttp = (a: { nome: string; mime: string; conteudo: Buffer }, cache = "private, max-age=3600") =>
  new Response(new Uint8Array(a.conteudo), {
    headers: {
      "Content-Type": a.mime,
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(a.nome)}`,
      "Cache-Control": cache,
    },
  });

export const pagina = (texto: string, status: number) =>
  new Response(`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Ergue</title><body style="font:20px/1.5 sans-serif;max-width:32em;margin:15vh auto;padding:0 1em;color:#26292c"><p>${texto.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</p>`, {
    status, headers: { "Content-Type": "text/html; charset=utf-8" },
  });

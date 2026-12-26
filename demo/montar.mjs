// Junta tudo em demo/saida/index.html, uma página só: node demo/montar.mjs
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { build } from "esbuild";

const ler = (f, m = "utf8") => readFileSync(f, m);
const uri = (f, tipo) => `data:${tipo};base64,${readFileSync(f).toString("base64")}`;
const trocas = [
  [/(^@\/app\/acoes\/|\/lib\/(consultas|db|sessao)$|\.\/(consultas|db|sessao)\.ts$|lib\/consultas\.ts$)/, "demo/banco.ts"],
  [/^next\/(link|navigation)$/, "demo/navegacao.tsx"],
  [/^(puppeteer-core|node:fs\/promises|node:path|server-only)$/, "demo/vazio.ts"],
];
const plugin = {
  name: "demo",
  setup(b) {
    b.onResolve({ filter: /.*/ }, (a) => {
      for (const [re, para] of trocas) if (re.test(a.path)) return { path: resolve(para) };
      if (a.path.startsWith("@/")) return b.resolve("./" + a.path.slice(2), { resolveDir: resolve("src"), kind: a.kind });
    });
    b.onLoad({ filter: /src\/.*\.tsx$/ }, (a) => ({
      loader: "tsx",
      contents: ler(a.path)
        .replace(/`\/api\/arquivo\/\$\{([^}]+)\}`/g, "globalThis.arquivoUrl($1)")
        .replace(/"(\/logo\/[\w-]+\.svg)"/g, (_, f) => JSON.stringify(uri("public" + f, "image/svg+xml"))),
    }));
  },
};
const r = await build({
  entryPoints: ["demo/principal.tsx"], bundle: true, write: false, format: "esm", target: "es2022", jsx: "automatic", minify: true, charset: "utf8", plugins: [plugin],
  define: { "process.env.NODE_ENV": '"production"', "process.env.CHROMIUM_PATH": '""', "process.cwd": "String", "Buffer.from": "String", LOGO_SVG: JSON.stringify(ler("public/logo/logo.svg")) },
});
const fonte = (pasta, familia, peso) =>
  `@font-face{font-family:"${familia}";font-weight:${peso};src:url(${uri(`node_modules/@fontsource/${pasta}/files/${pasta}-latin-${peso}-normal.woff2`, "font/woff2")})}`;
const css = [fonte("barlow", "Barlow", 400), fonte("barlow", "Barlow", 600), fonte("barlow-condensed", "Barlow Condensed", 700), ler("src/app/globals.css"), ler("demo/demo.css")].join("\n");
mkdirSync("demo/saida", { recursive: true });
writeFileSync("demo/saida/index.html", `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>Demonstração da Ergue</title>
<meta name="claude:search" content="Demonstração clicável do sistema de orçamento e obras da Ergue, uma construtora. A pessoa cria orçamentos a partir de medidas, vê insumos, mão de obra, serralheria e lista de corte, abre contrato e cronograma e acompanha etapas e cobranças de obras fictícias. Visual em laranja e cinza escuro, com menu lateral.">
<meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head>
<body><div id="app"><p style="padding:2rem">Abrindo a demonstração…</p></div>
<script type="module">${r.outputFiles[0].text.replaceAll("</script", "<\\/script")}</script></body></html>
`);
console.log("demo/saida/index.html", Math.round(ler("demo/saida/index.html").length / 1024), "KB");

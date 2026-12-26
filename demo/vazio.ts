// No lugar do que só existe no servidor. O "navegador" de PDF devolve o próprio HTML do documento.
declare const LOGO_SVG: string;
let html = "";
const pagina = { setJavaScriptEnabled() {}, setRequestInterception() {}, on() {}, setContent(h: string) { html = h; }, pdf: () => html, close() {} };
export default { launch: async () => ({ connected: true, newPage: async () => pagina, pages: async () => [1], close() {} }) };
export const readFile = async (_: string, modo?: string) => (modo ? LOGO_SVG : { toString: () => "" });
export const join = (...p: string[]) => p.join("/");

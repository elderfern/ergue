const CORES: Record<string, string> = { enviado: "laranja", aprovado: "verde", recusado: "vermelho", vencido: "vermelho", concluida: "verde", andamento: "laranja" };
const NOMES: Record<string, string> = { andamento: "em andamento", concluida: "concluída" };
export const Status = ({ s }: { s: string }) => <span className={`etiqueta ${CORES[s] ?? ""}`}>{NOMES[s] ?? s}</span>;

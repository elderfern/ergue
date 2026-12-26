import Link from "next/link";
import type { LinhaObra, LinhaOrcamento } from "@/lib/consultas";
import { data, dias, reais } from "@/lib/formato";
import { Status } from "./status";

export function ListaObras({ obras }: { obras: LinhaObra[] }) {
  return obras.map((o) => (
    <div className="obra" key={o.id}>
      <div><h3><Link href={`/obras/${o.id}`}>{o.nome}</Link></h3><span className="fraco">{o.cliente}</span></div>
      <div>{o.atual}<div className="regua" role="img" aria-label={`${o.feitas} de ${o.total} etapas concluídas`}>{Array.from({ length: o.total }, (_, i) => <i key={i} className={i < o.feitas ? "sim" : ""} />)}</div></div>
      <div>{o.status === "concluida" ? <Status s="concluida" /> : o.atraso ? <span className="etiqueta vermelho">{dias(o.atraso)} de atraso</span> : <span className="etiqueta verde">no prazo</span>}<div className="fraco">{o.status === "concluida" ? "terminou" : "termina"} em {data(o.fim)}</div></div>
      <div className="num"><strong>{reais(o.saldo)}</strong><div className="fraco">{o.cobrar ? `${reais(o.cobrar)} já pode cobrar` : "a receber"}</div></div>
    </div>
  ));
}

export function TabelaOrcamentos({ linhas }: { linhas: LinhaOrcamento[] }) {
  return (
    <div className="rolar"><table>
      <thead><tr><th>Obra</th><th>Cliente</th><th>Situação</th><th>Validade</th><th className="num">Valor</th></tr></thead>
      <tbody>{linhas.map((o) => (
        <tr key={o.id}>
          <td><Link href={`/orcamentos/${o.id}`}><b>{o.obra}</b></Link>{o.tipo === "aditivo" && ` · aditivo ${o.numero}`}{o.versao > 1 && <span className="fraco"> · versão {o.versao}</span>}</td>
          <td>{o.cliente}</td><td><Status s={o.status} /></td><td>{data(o.validade)}</td><td className="num">{reais(o.valor)}</td>
        </tr>))}
      </tbody>
    </table></div>
  );
}

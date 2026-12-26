"use client";
import { abrirConta, margemParaLucro, type Dados, type Resultado } from "@/lib/calculo";
import { dias, numero, reais } from "@/lib/formato";
import { Campo, Numero } from "./base";

/** Mostra quanto do preço é da equipe e quanto fica para quem toca a obra. Nunca vai para o cliente. */
export function Lucro({ dados, r, margem, mudar }: { dados: Dados; r: Resultado; margem: number; mudar?: (margem: number) => void }) {
  const c = abrirConta(dados, r);
  if (c.custo <= 0 && r.valor <= 0) return null;
  const presas = dados.etapas.filter((e) => e.ajusteValor !== null).map((e) => e.nome);
  return (
    <section className="painel lucro"><div className="entre"><h2>Quanto sobra para você</h2><span className="etiqueta">só você vê, o cliente não</span></div>
      <div className="conta">
        <div><span>Você paga à equipe</span><strong>{reais(c.custo)}</strong></div>
        <div className={c.lucro > 0 ? "sobra" : "falta"}><span>{c.lucro < 0 ? "Seu prejuízo" : "Seu lucro"}</span><strong>{reais(Math.abs(c.lucro))}</strong>
          {c.lucro > 0 && r.diasTrabalho > 0 && <small>{reais(Math.round(c.lucro / r.diasTrabalho))} por dia, em {dias(r.diasTrabalho)} de trabalho</small>}</div>
        <div><span>Preço para o cliente</span><strong>{reais(r.valor)}</strong></div>
      </div>
      {mudar && <>
        <div className="grade" style={{ maxWidth: "32rem" }}>
          <Campo rotulo="Quanto quero ganhar"><Numero dinheiro valor={c.lucro} mudar={(v) => mudar(margemParaLucro(dados, r, v ?? 0))} sufixo="reais" /></Campo>
          <Campo rotulo="Ou em porcentagem"><Numero valor={Math.round(margem * 100) / 100} mudar={(v) => mudar(Math.min(1000, v ?? 0))} sufixo="%" /></Campo>
        </div>
        <p className="fraco">A porcentagem é em cima do que você paga à equipe. Mudou um, o outro e o preço mudam juntos.
          {presas.length > 0 && ` O preço digitado à mão não muda em: ${presas.join(", ")}.`}</p>
      </>}
      {c.lucro <= 0 && <p className="aviso erro">{c.lucro < 0 ? "O preço não paga nem a equipe." : "Assim você só paga a equipe e não ganha nada."}</p>}
      <details><summary>Como a conta foi feita</summary>
        <p className="fraco">Cada serviço tem uma quantidade de dias. Os dias, vezes as pessoas, dão as diárias, e cada diária é multiplicada pelo valor dela.</p>
        <div className="rolar"><table><thead><tr><th>Função</th><th className="num">Você paga</th></tr></thead><tbody>
          {c.equipe.map((x) => <tr key={x.nome + x.diaria}><td>{x.nome}<div className="fraco">{numero(x.diarias)} {x.diarias === 1 ? "diária" : "diárias"} × {reais(x.diaria)}</div></td><td className="num">{reais(x.total)}</td></tr>)}
          {c.ajustes !== 0 && <tr><td>Custos mudados à mão</td><td className="num">{reais(c.ajustes)}</td></tr>}
          <tr><td><b>Total da equipe</b></td><td className="num"><b>{reais(c.custo)}</b></td></tr>
        </tbody></table></div>
        <p className="fraco">O material fica fora: quem compra é o cliente.</p>
      </details>
    </section>
  );
}

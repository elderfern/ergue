import type { GrupoEquipe } from "@/lib/calculo";
import { dias, gente } from "@/lib/formato";

/** Quem vai em cada etapa. Nunca vai para o cliente. */
export function Equipe({ grupos }: { grupos: GrupoEquipe[] }) {
  if (!grupos.length) return null;
  return (
    <section className="painel"><div className="entre"><h2>Sua equipe em cada etapa</h2><span className="etiqueta">só você vê, o cliente não</span></div>
      <table className="equipe"><tbody>{grupos.map((g, n) => (
        <tr key={n}><td><b>{g.nome}</b>{g.quando && <div className="fraco">{g.quando}</div>}</td>
          <td>{g.servicos.map((s, k) => <div key={k}>{s.pessoas.length ? s.pessoas.map((p) => gente(p.pessoas, p.nome)).join(", ") : "sem equipe no cadastro"}<div className="fraco">{s.nome}, {dias(s.dias)}</div></div>)}</td></tr>))}
      </tbody></table>
    </section>
  );
}

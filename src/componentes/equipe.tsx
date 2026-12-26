import { diasComEquipe, equipeDe, type Dados, type EquipeCopia, type GrupoEquipe, type Item, type Resultado } from "@/lib/calculo";
import type { Funcao } from "@/lib/consultas";
import { dias, gente, reais } from "@/lib/formato";
import { Ajuste } from "./base";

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

/** No rascunho, dá para pôr ou tirar gente em cada serviço, só neste orçamento. */
export function EquipeEditor({ dados, r, funcoes, mudar }: { dados: Dados; r: Resultado; funcoes: Funcao[]; mudar: (etapaId: string, itemId: string, p: Partial<Item>) => void }) {
  const etapas = dados.etapas.map((e, n) => ({ e, itens: e.itens.map((i, k) => ({ i, c: r.etapas[n].itens[k] })).filter((x) => x.c.quantidade > 0) })).filter((x) => x.itens.length);
  if (!etapas.length) return null;
  return (
    <section className="painel"><div className="entre"><h2>Sua equipe em cada etapa</h2><span className="etiqueta">só você vê, o cliente não</span></div>
      <p className="fraco">Mude a quantidade de gente só neste orçamento. Com menos gente, o prazo aumenta e o preço não baixa. Se na sua obra levar outro tempo, digite os dias.</p>
      {etapas.map(({ e, itens }) => <div key={e.id} className="turma"><h3>{e.nome}</h3>
        {itens.map(({ i, c }) => {
          const lista = i.equipeAjustada ?? i.equipe;
          const por = (nova: EquipeCopia[]) => {
            // Voltou a ficar igual ao cadastro: deixa de ser um ajuste.
            const vivos = nova.filter((x) => x.pessoas > 0 || i.equipe.some((y) => y.funcaoId === x.funcaoId));
            const igual = vivos.length === i.equipe.length && vivos.every((x) => i.equipe.some((y) => y.funcaoId === x.funcaoId && y.pessoas === x.pessoas));
            trocarEquipe(igual ? undefined : vivos);
          };
          // Dias digitados à mão valiam para a equipe de antes: acompanham a troca, para o preço não baixar.
          const trocarEquipe = (nova: EquipeCopia[] | undefined) =>
            mudar(e.id, i.id, { equipeAjustada: nova, ajusteDias: i.ajusteDias === null ? null : diasComEquipe(i.ajusteDias, lista, nova ?? i.equipe) });
          const total = lista.reduce((t, x) => t + x.pessoas, 0);
          const somar = (f: EquipeCopia, n: number) => por(lista.map((x) => (x.funcaoId === f.funcaoId ? { ...x, pessoas: Math.min(100, Math.max(0, x.pessoas + n)) } : x)));
          const fora = funcoes.filter((f) => !lista.some((x) => x.funcaoId === f.id));
          return (
            <div key={i.id} className="servico" role="group" aria-label={i.nome}>
              <div><b>{i.nome}</b><div className="fraco">{equipeDe(i).length ? `${dias(c.dias)} × ${reais(c.equipeDia)} por dia` : "sem equipe no cadastro"}</div>
                {i.ajusteValor !== null && <div className="fraco">Você digitou {reais(i.ajusteValor)} para este serviço, então mudar a gente não muda o custo.</div>}
                {i.equipeAjustada && <button className="link voltar" onClick={() => trocarEquipe(undefined)}>Voltar para a equipe do cadastro</button>}</div>
              <div className="gente">{lista.map((f) => <div key={f.funcaoId}>
                <button className="mais" aria-label={`Tirar ${f.nome}`} disabled={f.pessoas === 0 || total === 1} onClick={() => somar(f, -1)}>−</button>
                <output>{f.pessoas}</output>
                <button className="mais" aria-label={`Pôr ${f.nome}`} onClick={() => somar(f, 1)}>+</button><span>{f.nome}</span></div>)}
                {fora.length > 0 && <select aria-label={`Pôr outra função em ${i.nome}`} value="" onChange={(x) => { const f = funcoes.find((y) => y.id === Number(x.target.value))!; por([...lista, { funcaoId: f.id, nome: f.nome, pessoas: 1, diaria: f.diaria }]); }}>
                  <option value="">Pôr outra função…</option>{fora.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}</select>}
              </div>
              <label className="campo"><span>Dias</span><Ajuste inteiro calculado={c.diasCalculados} ajuste={i.ajusteDias} mudar={(v) => mudar(e.id, i.id, { ajusteDias: v })} rotulo={`Dias de trabalho de ${i.nome}`} /></label>
            </div>
          );
        })}</div>)}
    </section>
  );
}

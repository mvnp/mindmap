// Cursos liberados para um aluno, cada um com o seu prazo. Serve à tela Usuários (master) e à de Alunos (professor).
import { acessoTexto, hoje } from '@/lib/membros-core';

// o que o servidor recebe
export const paraEnviar = f => f.cursos.map(id => ({ id, ate: f.prazos[id] || null }));

// f: { cursos: [id], prazos: { id: data } } · muda: recebe uma função (f atual → f novo) · grupos: [{ id, titulo, cursos }], nulo enquanto carrega
export default function Matriculas({ f, muda, grupos, produtos, vazio }) {
  const matricula = id => muda(s => ({ ...s, cursos: s.cursos.includes(id) ? s.cursos.filter(x => x !== id) : [...s.cursos, id] }));
  const prazo = (id, ate) => muda(s => ({ ...s, prazos: { ...s.prazos, [id]: ate } }));
  // compra de um produto: marca os cursos dele com o prazo contado de hoje. Nunca encurta o acesso que a pessoa já tem
  const liberar = p => muda(s => {
    const prazos = { ...s.prazos }, novo = p.acesso_dias ? hoje(p.acesso_dias) : '';
    for (const c of p.cursos) { const tem = s.cursos.includes(c), atual = prazos[c] || ''; prazos[c] = !novo || (tem && !atual) ? '' : tem && atual > novo ? atual : novo; }
    return { ...s, prazos, cursos: [...new Set([...s.cursos, ...p.cursos])] };
  });
  const com = grupos?.filter(p => p.cursos.length), vendidos = produtos.filter(p => p.cursos.length);
  return (
    <div className="usr-ferr" role="group" aria-label="Cursos liberados para este aluno">
      <span>Cursos liberados<small> · os demais aparecem para ele com cadeado. Sem data, o acesso é vitalício</small></span>
      {vendidos.length > 0 && <div><small>Liberar o que a pessoa comprou:</small>{vendidos.map(p => <button key={p.id} type="button" className="usr-prod" onClick={() => liberar(p)}>＋ {p.titulo} <small>{acessoTexto(p.acesso_dias).replace('Acesso ', '')}{p.ativo ? '' : ', inativo'}</small></button>)}</div>}
      {!com ? <small>Carregando…</small> : !com.length ? <small>{vazio}</small>
        : com.map(p => <div key={p.id}><small>{p.titulo}</small>{p.cursos.map(c => { const on = f.cursos.includes(c.id), ate = f.prazos[c.id] || ''; return <span key={c.id} className="usr-curso"><label><input type="checkbox" checked={on} onChange={() => matricula(c.id)} />{c.titulo}</label>{on && <label>até<input type="date" aria-label={`Último dia de acesso a ${c.titulo}`} value={ate} onChange={e => prazo(c.id, e.target.value)} />{ate && ate < hoje() && <b>vencido</b>}</label>}</span>; })}</div>)}
    </div>
  );
}

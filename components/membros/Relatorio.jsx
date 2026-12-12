'use client';
// Relatório do curso (master): quanto cada aluno assistiu de cada aula.
import { useEffect, useState } from 'react';
import { MINIMO, diaBR, hoje } from '@/lib/membros-core';
import { call } from '../api';
import { Modal } from '../roadmap/Modals';
import { quando } from './Shell';

export default function Relatorio({ curso, onClose }) {
  const [d, setD] = useState(null), [erro, setErro] = useState(''), [aberto, setAberto] = useState(0);
  useEffect(() => { call(`/api/membros/relatorio/${curso.id}`).then(setD, e => setErro(e.message)); }, [curso.id]);
  const pct = p => `${Math.floor(p * 100 + 1e-6)}%`;
  return (
    <Modal title={`Alunos de “${curso.titulo}”`} onClose={onClose} wide className="mb-modal">
      <div className="mb-form mb-rel">
        {!d && <p className={erro ? 'warn' : 'ct-hint'}>{erro || 'Carregando…'}</p>}
        {d && !d.alunos.length && <p className="mb-vazio">Nenhum aluno matriculado. Libere este curso para alguém em Usuários, no menu da conta do Mindmap.</p>}
        {d?.alunos.length > 0 && <p className="ct-hint">Em dia = assistiu pelo menos {MINIMO * 100}% do vídeo (ou marcou como concluída, quando a aula não tem vídeo). Clique no aluno para ver aula por aula.</p>}
        {d?.alunos.map(u => {
          const ok = u.aulas.filter(a => a.ok).length, on = aberto === u.id;
          return (
            <section key={u.id}>
              <button type="button" aria-expanded={on} onClick={() => setAberto(on ? 0 : u.id)}><span><b>{u.nome}</b><small>{u.email}</small>{u.ate && <small>{u.ate < hoje() ? 'Acesso vencido em' : 'Acesso até'} {diaBR(u.ate)}</small>}</span><span className="mb-pct"><span style={{ width: `${d.aulas.length ? ok / d.aulas.length * 100 : 0}%` }} /></span><em>{ok} de {d.aulas.length} em dia</em><small>{u.visto ? `Último acesso ${quando(u.visto)}` : 'Ainda não começou'}</small></button>
              {on && <table><thead><tr><th>Aula</th><th>Assistido</th><th>Situação</th></tr></thead><tbody>
                {d.aulas.map((a, i) => { const x = u.aulas[i]; return <tr key={a.id}><td>{a.titulo}<small>{a.categoria} · {a.modulo}</small></td><td>{a.video ? pct(x.parte) : 'Sem vídeo'}</td><td className={x.ok ? 'ok' : ''}>{x.ok ? 'Em dia' : x.parte > 0 ? 'Em andamento' : 'Falta ver'}</td></tr>; })}
              </tbody></table>}
            </section>
          );
        })}
      </div>
      <div className="modal-actions"><button type="button" onClick={onClose}>Fechar</button></div>
    </Modal>
  );
}

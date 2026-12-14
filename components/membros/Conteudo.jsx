'use client';
import { andamento, duracaoCurta } from '@/lib/membros-core';
import Icone from './Icone';
import { Ferramentas } from './Pecas';

export default function Conteudo({ titulo = 'Conteúdo do curso', categoria, modulos = categoria.modulos, aberto, setAberto, atual, ir, editar, acoes }) {
  return (
    <aside className="mb-lado" aria-label={titulo}>
      <h2>{titulo}</h2>
      {modulos.map((m, i) => {
        const trancado = m.bloqueado && !editar, on = aberto === m.id && !trancado, p = andamento(m.aulas);
        return (
          <section key={m.id} className={`${on ? 'on' : ''}${m.bloqueado ? ' off' : ''}`}>
            <button type="button" className="mb-lado-h" aria-expanded={on} disabled={trancado} title={trancado ? 'Indisponível no momento' : undefined} onClick={() => setAberto(on ? null : m.id)}>
              <span><small>Módulo {i + 1}</small><b>{m.titulo}</b></span>
              {m.bloqueado ? <Icone n="cadeado" t={16} /> : <em>{p.total > 0 && p.feitas === p.total && <Icone n="certo" t={14} />}{p.feitas}/{p.total}</em>}{!trancado && <Icone n="baixo" t={18} className={on ? 'vira' : ''} />}
            </button>
            {on && <ul>
              {m.aulas.map((x, j) => <li key={x.id}>
                <button type="button" className={`mb-aula${x.id === atual?.id ? ' on' : ''}`} aria-current={x.id === atual?.id ? 'true' : undefined} onClick={() => ir(x)}>
                  <Icone n={x.concluida ? 'feito' : x.id === atual?.id ? 'aula' : 'circulo'} t={18} className={x.concluida ? 'ok' : x.id === atual?.id ? 'cor' : ''} /><span>{x.titulo}{x.concluida && <i className="mb-so-leitor"> (concluída)</i>}</span>{x.duracao > 0 && <small>{duracaoCurta(x.duracao)}</small>}
                </button>
                {editar && <Ferramentas acoes={acoes} nivel="aula" item={x} i={j} n={m.aulas.length} />}
              </li>)}
              {!m.aulas.length && !editar && <li className="mb-lado-v">Nenhuma aula ainda.</li>}
              {editar && <li><button type="button" className="mb-aula nova" onClick={() => acoes.novo('aula', m.id)}><Icone n="mais" t={18} /><span>Nova aula</span></button></li>}
            </ul>}
          </section>
        );
      })}
      {editar && <button type="button" className="mb-aula nova" onClick={() => acoes.novo('modulo', categoria.id, categoria.formato)}><Icone n="mais" t={18} /><span>Novo módulo</span></button>}
    </aside>
  );
}

'use client';
// Módulos em acordeão, com as aulas dentro. Na página da aula (ao lado do vídeo) e, no aplicativo, na página do curso.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { andamento, duracaoCurta } from '@/lib/membros-core';
import Icone from './Icone';
import { Ferramentas } from './Pecas';

// inicial: id do módulo que começa aberto · atual: id da aula na tela · onAula(aula): troca sem recarregar; sem ela, a aula é um link
export default function Conteudo({ modulos, inicial = null, atual, onAula, editar, acoes }) {
  const [aberto, setAberto] = useState(inicial);
  useEffect(() => setAberto(inicial), [inicial, atual]);
  return modulos.map((m, i) => {
    const trancado = m.bloqueado && !editar, on = aberto === m.id && !trancado, p = andamento(m.aulas);
    return (
      <section key={m.id} className={`${on ? 'on' : ''}${m.bloqueado ? ' off' : ''}`}>
        <button type="button" className="mb-lado-h" aria-expanded={on} disabled={trancado} title={trancado ? 'Indisponível no momento' : undefined} onClick={() => setAberto(on ? null : m.id)}>
          <span><small>Módulo {i + 1}</small><b>{m.titulo}</b></span>
          {m.bloqueado ? <Icone n="cadeado" t={16} /> : <em>{p.total > 0 && p.feitas === p.total && <Icone n="certo" t={14} />}{p.feitas}/{p.total}</em>}{!trancado && <Icone n="baixo" t={18} className={on ? 'vira' : ''} />}
        </button>
        {on && <ul>
          {m.aulas.map((x, j) => {
            const aqui = x.id === atual, classe = `mb-aula${aqui ? ' on' : ''}`;
            const dentro = <><Icone n={x.concluida ? 'feito' : aqui ? 'aula' : 'circulo'} t={18} className={x.concluida ? 'ok' : aqui ? 'cor' : ''} /><span>{x.titulo}{x.concluida && <i className="mb-so-leitor"> (concluída)</i>}</span>{x.duracao > 0 && <small>{duracaoCurta(x.duracao)}</small>}</>;
            return (
              <li key={x.id}>
                {onAula ? <button type="button" className={classe} aria-current={aqui ? 'true' : undefined} onClick={() => onAula(x)}>{dentro}</button> : <Link className={classe} href={x.url}>{dentro}</Link>}
                {editar && <Ferramentas acoes={acoes} nivel="aula" item={x} i={j} n={m.aulas.length} />}
              </li>
            );
          })}
          {!m.aulas.length && !editar && <li className="mb-lado-v">Nenhuma aula ainda.</li>}
          {editar && <li><button type="button" className="mb-aula nova" onClick={() => acoes.novo('aula', m.id)}><Icone n="mais" t={18} /><span>Nova aula</span></button></li>}
        </ul>}
      </section>
    );
  });
}

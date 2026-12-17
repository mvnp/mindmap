'use client';
import { useState } from 'react';
import { Modal } from './Modals';
import AiField from './AiField';

const GRUPOS = { marketing: 'Marketing', engajamento: 'Engajamento', fidelizacao: 'Fidelização' };
const faixa = n => (n == null ? 'none' : n >= 8 ? 'alta' : n >= 5 ? 'media' : 'baixa');
const nota = n => (n == null ? '—' : Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 1 }));
export const Nota = ({ n }) => <b className={`rm-nota ${faixa(n)}`} title={n == null ? 'Sem avaliação' : `Nota ${nota(n)} de 10`}>{nota(n)}</b>;

export const AVALIAR = 'Avalie este roteiro em todas as diretivas do projeto.';
// o que muda de uma ferramenta para outra: as Landing Pages passam os seus requisitos (components/landing/Requisitos.jsx). avaliados(n, total): frase do aviso
const DIRETIVAS = {
  grupos: GRUPOS, chave: 'diretiva_id', campo: 'diretiva', um: 'diretiva', nomeDe: 'Nome da diretiva', rotulo: 'Diretivas', Rotulo: 'Diretiva', editar: 'Editar as diretivas do projeto', mudou: 'O texto mudou depois da avaliação.', avaliados: (n, t) => `${n} de ${t} diretivas avaliadas.`,
  avaliar: AVALIAR, aplicar: d => `Melhore o roteiro na diretiva "${d.nome}" aplicando a sugestão da avaliação, sem piorar as outras, e reavalie.`, dicaAplicar: 'Pede à IA para aplicar esta sugestão no roteiro',
};

// painel ao lado do bloco de notas: nota geral + ranking das diretivas, com nota, explicação e sugestão · sem ask (somente leitura): sem os botões da IA e de edição
export function DirectivesPanel({ item, diretivas, busy, vazio, ask, onEdit, tipo: t = DIRETIVAS }) {
  const [ordem, setOrdem] = useState('peso');
  const by = new Map(item.avaliacoes.map(a => [a[t.chave], a]));
  const list = diretivas.map((d, i) => ({ ...d, i, av: by.get(d.id) }));   // já vem do maior para o menor peso
  if (ordem === 'nota') list.sort((a, b) => (a.av?.nota ?? 11) - (b.av?.nota ?? 11) || a.i - b.i);   // sem nota vai para o fim
  const medias = Object.entries(t.grupos).map(([g, nome]) => {
    const l = list.filter(d => d.grupo === g && d.av), p = l.reduce((s, d) => s + d.peso, 0);
    return { g, nome, m: p ? l.reduce((s, d) => s + d.av.nota * d.peso, 0) / p : null };
  });
  const n = item.avaliacoes.length;
  return (
    <aside className="rm-dir" aria-label={`${t.rotulo} e notas`}>
      <div className="rm-geral">
        <div className={`rm-big ${faixa(item.nota)}`}><b>{nota(item.nota)}</b><small>de 10</small></div>
        <div className="rm-medias">
          {medias.map(x => <div key={x.g}><span>{x.nome}</span><i><em className={faixa(x.m)} style={{ width: `${(x.m ?? 0) * 10}%` }} /></i><b>{nota(x.m)}</b></div>)}
        </div>
      </div>
      {item.desatualizada && <p className="rm-stale">{t.mudou} {ask && <button disabled={busy || vazio} onClick={() => ask(t.avaliar)}>✦ Reavaliar</button>}</p>}
      {!n && <p className="rm-stale off">Ainda sem avaliação.{!vazio && ask && <button disabled={busy} onClick={() => ask(t.avaliar)}>✦ Avaliar agora</button>}</p>}
      {n > 0 && n < diretivas.length && <p className="rm-stale off">{t.avaliados(n, diretivas.length)}</p>}
      <div className="rm-dir-h"><span>Ordem</span>
        <button className={ordem === 'peso' ? 'on' : ''} aria-pressed={ordem === 'peso'} onClick={() => setOrdem('peso')}>Importância</button>
        <button className={ordem === 'nota' ? 'on' : ''} aria-pressed={ordem === 'nota'} onClick={() => setOrdem('nota')}>Pior nota</button>
        {onEdit && <button className="ed" title={t.editar} onClick={onEdit}>⚙ {t.rotulo}</button>}
      </div>
      <ol>
        {list.map(d => (
          <li key={d.id}>
            <div className="rm-d-h"><span><strong>{d.nome}</strong><small>{t.grupos[d.grupo]} · peso {d.peso}</small></span><Nota n={d.av?.nota} /></div>
            <p className={d.av ? '' : 'req'}>{d.av?.justificativa || d.descricao}</p>
            {d.av?.sugestao && (
              <p className="sug">{d.av.sugestao}
                {ask && <button disabled={busy} title={t.dicaAplicar} onClick={() => ask(t.aplicar(d))}>✦ Aplicar</button>}
              </p>
            )}
          </li>
        ))}
      </ol>
    </aside>
  );
}

export function DirectivesModal({ projeto, call, onChanged, onClose }) {
  return (
    <ListaModal tipo={DIRETIVAS} titulo={`Diretivas de “${projeto.nome}”`} inicial={projeto.diretivas} onClose={onClose} ai={{ call, extra: { projeto: projeto.id } }}
      dica="Valem para todos os roadmaps do projeto. O peso (1 a 5) define a posição no ranking e quanto a diretiva conta na nota geral. Mudar o nome ou a descrição apaga as notas antigas daquela diretiva."
      salvar={async b => { await call(`/api/roadmap/projetos/${projeto.id}/diretivas`, 'PUT', b); await onChanged(); }} />
  );
}

// editor da lista de critérios. ai: { call, url?, extra?, semPesquisa? } (botão ✦) · salvar({ salvar, remover })
export function ListaModal({ tipo: t, titulo, dica, inicial, ai: base, salvar, onClose }) {
  const [list, setList] = useState(() => inicial.map(d => ({ ...d, k: d.id })));
  const [gone, setGone] = useState([]), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const set = (k, p) => setList(l => l.map(d => (d.k === k ? { ...d, ...p } : d)));
  const remove = d => { setList(l => l.filter(x => x.k !== d.k)); if (d.id) setGone(g => [...g, d.id]); };
  const save = async () => {
    setBusy(true); setErr('');
    try { await salvar({ salvar: list.map(({ k, ...d }) => d), remover: gone }); onClose(); }
    catch (e) { setErr(e.message); setBusy(false); }
  };
  const ai = d => ({ ...base, contexto: { ...base.contexto, [t.nomeDe]: d.nome, Critério: d.descricao, Grupo: t.grupos[d.grupo], [`${t.rotulo} que já existem`]: list.filter(x => x.k !== d.k).map(x => x.nome).join(', ') } });
  return (
    <Modal title={titulo} onClose={onClose} busy={busy} wide className="tall">
      <p className="ct-hint">{dica}</p>
      <div className="rm-dlist rm-form">
        {list.map(d => (
          <div key={d.k} className="rm-dedit">
            <AiField ai={ai(d)} campo={`${t.campo}.nome`} value={d.nome} maxLength={80} placeholder={t.nomeDe} aria-label="Nome" onChange={v => set(d.k, { nome: v })} />
            <select value={d.grupo} aria-label="Grupo" onChange={e => set(d.k, { grupo: e.target.value })}>{Object.entries(t.grupos).map(([g, n]) => <option key={g} value={g}>{n}</option>)}</select>
            <select value={d.peso} aria-label="Peso" onChange={e => set(d.k, { peso: Number(e.target.value) })}>{[5, 4, 3, 2, 1].map(n => <option key={n} value={n}>Peso {n}</option>)}</select>
            <button type="button" className="ct-x" title={`Remover ${t.um}`} onClick={() => remove(d)}>×</button>
            <AiField ai={ai(d)} campo={`${t.campo}.descricao`} multiline rows={2} value={d.descricao} maxLength={500} placeholder="O que precisa acontecer para merecer 10?" aria-label="Descrição" onChange={v => set(d.k, { descricao: v })} />
          </div>
        ))}
      </div>
      <div className="modal-actions">
        <button type="button" onClick={() => setList(l => [{ k: `n${Date.now()}`, grupo: Object.keys(t.grupos)[0], nome: '', descricao: '', peso: 3 }, ...l])}>＋ {t.Rotulo}</button>
        <span className="msg bad">{err}</span>
        <button type="button" disabled={busy} onClick={onClose}>Cancelar</button>
        <button type="button" className="primary" disabled={busy} onClick={save}>Salvar</button>
      </div>
    </Modal>
  );
}

'use client';
// Funções admin › Academy (somente master): lista, criação, edição, ativar/desativar e exclusão, com os usuários vinculados a cada uma.
import { useCallback, useEffect, useState } from 'react';
import { slugDe } from '@/lib/membros-core';
import AdminTela, { Janela } from './AdminTela';
import AreaHeadline, { HEADLINE, envioArea } from './AreaHeadline';
import { Field } from './AuthShell';
import { call } from './api';

const URL_API = '/api/admin/areas';
const semAcento = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

// a vazia = Academy nova. O perfil decide o papel de quem é vinculado: professor ou master gerencia; os demais são alunos
function Formulario({ a, onSaved, onClose }) {
  const [f, setF] = useState({ nome: a?.nome || '', slug: a?.slug || '', ativo: a?.ativo ?? true, ...Object.fromEntries(HEADLINE.map(k => [k, a?.[k] || ''])) }), [capa, setCapa] = useState();
  // professor que só estuda aqui vem desmarcado: marcar é pôr para gerenciar
  const [dentro] = useState(() => (a ? [...a.usuarios, ...a.alunos.filter(x => !x.professor)].map(u => u.id) : [])), [marcados, setMarcados] = useState(dentro);
  const [gente, setGente] = useState(null), [busca, setBusca] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  useEffect(() => { call('/api/admin/usuarios').then(setGente, e => setErr(e.message)); }, []);
  const muda = p => { setErr(''); setF(s => ({ ...s, ...p })); }, alterna = id => { setErr(''); setMarcados(l => (l.includes(id) ? l.filter(x => x !== id) : [...l, id])); };
  const salvar = async e => {
    e.preventDefault(); if (!marcados.length) return setErr('Vincule ao menos um usuário.');
    setBusy(true); setErr('');
    try { onSaved(await call(a ? `${URL_API}/${a.id}` : URL_API, a ? 'PATCH' : 'POST', envioArea({ ...f, vincular: marcados.filter(i => !dentro.includes(i)), desvincular: dentro.filter(i => !marcados.includes(i)) }, capa))); } catch (x) { setErr(x.message); setBusy(false); }
  };
  const q = semAcento(busca.trim()), nomeDe = u => `${u.nome} ${u.sobrenome}`.trim(), gerente = u => u.ferramentas.includes('professor'), estuda = id => a?.alunos.find(x => x.id === id);
  // os já vinculados vêm primeiro e ficam no lugar enquanto o formulário está aberto
  const vistos = (gente || []).filter(u => !q || semAcento(`${nomeDe(u)} ${u.email}`).includes(q)).sort((x, y) => dentro.includes(y.id) - dentro.includes(x.id));
  const ligados = (gente || []).filter(u => marcados.includes(u.id)), gerentes = ligados.filter(gerente).length, alunos = ligados.length - gerentes;
  const perdem = (gente || []).filter(u => !gerente(u) && estuda(u.id)?.cursos && !marcados.includes(u.id));
  return (
    <Janela titulo={a ? 'Editar Academy' : 'Nova Academy'} busy={busy} onClose={onClose} onSubmit={salvar}>
      <fieldset disabled={busy}>
        <Field label="Nome da Academy" required maxLength={40} autoComplete="off" autoFocus={!a} value={f.nome} onChange={e => muda({ nome: e.target.value })} />
        <div className="ars-end"><Field label="Endereço" maxLength={80} autoComplete="off" placeholder={slugDe(f.nome) || 'criado a partir do nome'} value={f.slug} onChange={e => muda({ slug: e.target.value })} onBlur={() => muda({ slug: slugDe(f.slug) })} />
          <small>/membros/area/{slugDe(f.slug) || slugDe(f.nome) || '…'}{a && slugDe(f.slug) !== a.slug && <b> · o link antigo para de funcionar</b>}</small></div>
        <AreaHeadline f={f} set={k => v => muda({ [k]: v })} salva={a?.headline} capa={capa} onCapa={v => { setErr(''); setCapa(v); }} onErro={setErr} disabled={busy} />
        <div className="ars-gente" role="group" aria-label="Usuários vinculados">
          <span>Usuários vinculados <small>{ligados.length ? `${plural(gerentes, 'gerente', 'gerentes')} · ${plural(alunos, 'aluno', 'alunos')}` : 'professor gerencia a Academy; os demais entram como alunos'}</small></span>
          <input type="search" placeholder="Buscar por nome ou e-mail" aria-label="Buscar usuário para vincular" value={busca} onChange={e => setBusca(e.target.value)} onKeyDown={e => e.key === 'Enter' && e.preventDefault()} />
          <div>{!gente && !err && <p>Carregando…</p>}{gente && !vistos.length && <p>Nenhum usuário encontrado.</p>}
            {vistos.map(u => { const on = marcados.includes(u.id), g = gerente(u); return <label key={u.id}><input type="checkbox" checked={on} onChange={() => alterna(u.id)} />
              <span><b>{nomeDe(u)}</b><small>{u.email}{g && !on && estuda(u.id) ? ' · é aluno desta Academy' : ''}</small></span>{on ? <i className={g ? 'g' : 'a'}>{g ? 'Gerente' : 'Aluno'}</i> : g && <em>{u.master ? 'Master' : 'Professor'}</em>}</label>; })}</div>
        </div>
        {perdem.length > 0 && <p className="warn">Ao salvar, {perdem.map(u => `${nomeDe(u)} perde ${plural(estuda(u.id).cursos, 'curso', 'cursos')}`).join(' e ')} desta Academy.</p>}
        {ligados.length > 0 && !gerentes && <p className="usr-nota">Sem nenhum professor vinculado, só o master gerencia esta Academy.</p>}
        {ligados.some(u => !gerente(u) && !dentro.includes(u.id)) && <p className="usr-nota">Os novos alunos entram inativos e com os cursos bloqueados. Para liberar, use <b>Alunos</b>, na própria Academy, ou <b>Usuários</b>.</p>}
        <label className="usr-op"><input type="checkbox" checked={f.ativo} onChange={e => muda({ ativo: e.target.checked })} /><span><b>Ativa</b><small>Desmarcada, os alunos deixam de ver a Academy e os cursos dela; os gerentes continuam editando</small></span></label>
      </fieldset>
      {err && <p className="warn" role="alert">{err}</p>}
      <div className="modal-actions"><button type="button" disabled={busy} onClick={onClose}>Cancelar</button><button className="primary" disabled={busy || !gente}>{busy ? 'Salvando…' : 'Salvar'}</button></div>
    </Janela>
  );
}

function Excluir({ a, onDeleted, onClose }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [nome, setNome] = useState(''), cheia = a.projetos > 0 || a.produtos > 0;
  const ok = async e => { e.preventDefault(); setBusy(true); try { await call(`${URL_API}/${a.id}`, 'DELETE'); onDeleted(); } catch (x) { setErr(x.message); setBusy(false); } };
  return (
    <Janela titulo="Excluir Academy?" busy={busy} onClose={onClose} onSubmit={ok}>
      {cheia ? <p><b>{a.nome}</b> é apagada com tudo o que há dentro: {plural(a.projetos, 'projeto', 'projetos')}, {plural(a.cursos, 'curso', 'cursos')} e {plural(a.produtos, 'produto', 'produtos')}, com aulas, arquivos, comentários e progresso. {a.alunos.length > 0 && <><b>{plural(a.alunos.length, 'aluno perde', 'alunos perdem')} o acesso</b> ao que {a.alunos.length === 1 ? 'comprou' : 'compraram'}. </>}As contas das pessoas continuam.</p>
        : <p><b>{a.nome}</b> não tem nenhum conteúdo. As contas das pessoas continuam.</p>}
      <p className="warn">Não dá para desfazer. Para só esconder dos alunos, use Desativar.</p>
      {cheia && <Field label={`Para confirmar, digite ${a.nome}`} autoComplete="off" autoFocus value={nome} onChange={e => setNome(e.target.value)} />}
      {err && <p className="warn" role="alert">{err}</p>}
      <div className="modal-actions"><button type="button" autoFocus={!cheia} disabled={busy} onClick={onClose}>Cancelar</button><button className="danger" disabled={busy || (cheia && nome.trim() !== a.nome)}>{busy ? 'Excluindo…' : 'Excluir Academy'}</button></div>
    </Janela>
  );
}

export default function AreasPanel({ onClose }) {
  const [lista, setLista] = useState(null), [busca, setBusca] = useState(''), [dlg, setDlg] = useState(null), [err, setErr] = useState(''), [busy, setBusy] = useState(0);
  const ler = useCallback(() => call(URL_API).then(l => { setLista(l); setErr(''); }, e => setErr(e.message)), []);
  useEffect(() => { ler(); }, [ler]);
  const salvo = () => { setDlg(null); ler(); };
  const ativar = async a => { setBusy(a.id); setErr(''); try { const n = await call(`${URL_API}/${a.id}`, 'PATCH', { ativo: !a.ativo }); setLista(l => l.map(x => (x.id === n.id ? n : x))); } catch (e) { setErr(e.message); } setBusy(0); };
  const q = semAcento(busca.trim()), vistos = (lista || []).filter(a => !q || semAcento([a.nome, ...a.usuarios.flatMap(u => [u.nome, u.email])].join(' ')).includes(q));
  return (
    <AdminTela titulo="Academies" erro={err} dialogo={!!dlg} onClose={onClose} cabecalho={<>
        {lista && <span className="dbv-sub">{lista.length}</span>}
        <input type="search" placeholder="Buscar por Academy ou usuário" aria-label="Buscar Academy" value={busca} onChange={e => setBusca(e.target.value)} />
        <button type="button" className="usr-novo" onClick={() => setDlg({ k: 'form' })}>＋ Nova Academy</button>
      </>}>
      <div className="usr-lista">
        {!lista && !err && <p className="dbv-empty">Carregando…</p>}
        {lista && <table>
          <thead><tr><th>Academy</th><th>Gerentes</th><th>Conteúdo</th><th>Situação</th><th><span className="usr-so-leitor">Ações</span></th></tr></thead>
          <tbody>{vistos.map(a => (
            <tr key={a.id}>
              <td><b>{a.nome}</b><div><a href={a.url}>{a.url}</a></div></td>
              <td>{a.usuarios.map(u => <div key={u.id} className="ars-quem">{u.nome}{!u.pode && <small> · sem o perfil Professor</small>}</div>)}{!a.usuarios.length && <span className="usr-sit pend">Só o master</span>}</td>
              <td>{plural(a.projetos, 'projeto', 'projetos')} · {plural(a.cursos, 'curso', 'cursos')} · {plural(a.alunos.length, 'aluno', 'alunos')}</td>
              <td><span className={`usr-sit ${a.ativo ? 'ok' : 'bad'}`}>{a.ativo ? 'Ativa' : 'Inativa'}</span></td>
              <td className="usr-ac"><button type="button" aria-label={`Editar ${a.nome}`} onClick={() => setDlg({ k: 'form', a })}>Editar</button>
                <button type="button" disabled={busy === a.id} aria-label={`${a.ativo ? 'Desativar' : 'Ativar'} ${a.nome}`} onClick={() => ativar(a)}>{a.ativo ? 'Desativar' : 'Ativar'}</button>
                <button type="button" className="del" aria-label={`Excluir ${a.nome}`} onClick={() => setDlg({ k: 'del', a })}>Excluir</button></td>
            </tr>
          ))}</tbody>
        </table>}
        {lista && !vistos.length && <p className="dbv-empty">{q ? 'Nenhuma Academy encontrada.' : 'Nenhuma Academy ainda. Crie a primeira em “Nova Academy”.'}</p>}
      </div>
      {dlg?.k === 'form' && <Formulario a={dlg.a} onSaved={salvo} onClose={() => setDlg(null)} />}
      {dlg?.k === 'del' && <Excluir a={dlg.a} onDeleted={salvo} onClose={() => setDlg(null)} />}
    </AdminTela>
  );
}

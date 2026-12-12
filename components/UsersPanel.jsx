'use client';
// Usuários (somente master): lista, criação, edição, bloqueio e exclusão, com as ferramentas que cada pessoa pode abrir.
import { useCallback, useEffect, useState } from 'react';
import { FERRAMENTAS, PADRAO } from '@/lib/ferramentas';
import { acessoTexto, hoje } from '@/lib/membros-core';
import AdminTela, { Janela } from './AdminTela';
import { Field, maskPhone } from './AuthShell';
import { call } from './api';

const URL_API = '/api/admin/usuarios';
const semAcento = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const situacao = u => (u.bloqueado ? ['Bloqueado', 'bad'] : u.verificado ? ['Ativo', 'ok'] : ['E-mail não confirmado', 'pend']);
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

// u vazio = usuário novo · eu: está editando a própria conta
function Formulario({ u, eu, onSaved, onClose }) {
  const [f, setF] = useState(() => ({ nome: u?.nome || '', sobrenome: u?.sobrenome || '', email: u?.email || '', telefone: maskPhone(u?.telefone || ''), senha: '', confirmar: '', master: !!u?.master, bloqueado: !!u?.bloqueado, verificado: false, ferramentas: u?.ferramentas || PADRAO, cursos: u?.cursos || [], prazos: u?.prazos || {} }));
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const set = k => e => setF(s => ({ ...s, [k]: e.target.type === 'checkbox' ? e.target.checked : k === 'telefone' ? maskPhone(e.target.value) : e.target.value }));
  const alterna = id => setF(s => ({ ...s, ferramentas: s.ferramentas.includes(id) ? s.ferramentas.filter(x => x !== id) : [...s.ferramentas, id] }));
  // cursos da área de membros, para matricular o aluno
  const aluno = !f.master && f.ferramentas.includes('membros'), [projetos, setProjetos] = useState(null), [produtos, setProdutos] = useState([]);
  useEffect(() => { if (aluno && !projetos) Promise.all([call('/api/membros'), call('/api/membros/produtos')]).then(([a, b]) => { setProjetos(a); setProdutos(b.filter(p => p.cursos.length)); }, e => setErr(e.message)); }, [aluno, projetos]);
  const matricula = id => setF(s => ({ ...s, cursos: s.cursos.includes(id) ? s.cursos.filter(x => x !== id) : [...s.cursos, id] }));
  const prazo = (id, ate) => setF(s => ({ ...s, prazos: { ...s.prazos, [id]: ate } }));
  // compra de um produto: marca os cursos dele com o prazo contado de hoje. Nunca encurta o acesso que a pessoa já tem
  const liberar = p => setF(s => {
    const prazos = { ...s.prazos }, novo = p.acesso_dias ? hoje(p.acesso_dias) : '';
    for (const c of p.cursos) { const tem = s.cursos.includes(c), atual = prazos[c] || ''; prazos[c] = !novo || (tem && !atual) ? '' : tem && atual > novo ? atual : novo; }
    return { ...s, prazos, cursos: [...new Set([...s.cursos, ...p.cursos])] };
  });
  const salvar = async e => {
    e.preventDefault();
    if (f.senha !== f.confirmar) return setErr('As senhas não conferem');
    if (!f.master && !f.ferramentas.length) return setErr('Escolha ao menos uma ferramenta. Para impedir a entrada, bloqueie o usuário.');
    setBusy(true); setErr('');
    try { onSaved(await call(u ? `${URL_API}/${u.id}` : URL_API, u ? 'PATCH' : 'POST', { ...f, cursos: f.cursos.map(id => ({ id, ate: f.prazos[id] || null })), telefone: f.telefone.replace(/\D/g, '') })); }
    catch (x) { setErr(x.message); setBusy(false); }
  };
  const senha = { type: 'password', minLength: 8, maxLength: 128, autoComplete: 'new-password', required: !u, placeholder: u ? 'Em branco: não muda' : undefined };
  return (
    <Janela titulo={u ? 'Editar usuário' : 'Novo usuário'} busy={busy} onClose={onClose} onSubmit={salvar}>
      <fieldset disabled={busy}>
        <div className="auth-row">
          <Field label="Nome" required maxLength={60} autoComplete="off" value={f.nome} onChange={set('nome')} autoFocus={!u} />
          <Field label="Sobrenome" required maxLength={60} autoComplete="off" value={f.sobrenome} onChange={set('sobrenome')} />
        </div>
        <div className="auth-row">
          <Field label="E-mail" type="email" required maxLength={254} autoComplete="off" value={f.email} onChange={set('email')} />
          <Field label="Telefone (opcional)" type="tel" inputMode="numeric" autoComplete="off" placeholder="(11) 91234-5678" value={f.telefone} onChange={set('telefone')} />
        </div>
        <div className="auth-row">
          <Field label={u ? 'Nova senha (mín. 8 caracteres)' : 'Senha (mín. 8 caracteres)'} {...senha} value={f.senha} onChange={set('senha')} />
          <Field label="Confirmar senha" {...senha} required={!u || !!f.senha} value={f.confirmar} onChange={set('confirmar')} />
        </div>
        <div className="usr-ferr" role="group" aria-label="Ferramentas que pode acessar">
          <span>Ferramentas que pode acessar{f.master && <small> · o master acessa todas</small>}</span>
          <div>{FERRAMENTAS.map(x => <label key={x.id}><input type="checkbox" checked={f.master || f.ferramentas.includes(x.id)} disabled={f.master} onChange={() => alterna(x.id)} />{x.acesso || x.nome}</label>)}</div>
        </div>
        {aluno && <div className="usr-ferr" role="group" aria-label="Cursos liberados para este aluno">
          <span>Cursos liberados<small> · os demais aparecem para ele com cadeado. Sem data, o acesso é vitalício</small></span>
          {produtos.length > 0 && <div><small>Liberar o que a pessoa comprou:</small>{produtos.map(p => <button key={p.id} type="button" className="usr-prod" onClick={() => liberar(p)}>＋ {p.titulo} <small>{acessoTexto(p.acesso_dias).replace('Acesso ', '')}{p.ativo ? '' : ', inativo'}</small></button>)}</div>}
          {!projetos ? <small>Carregando…</small> : projetos.some(p => p.cursos.length)
            ? projetos.filter(p => p.cursos.length).map(p => <div key={p.id}><small>{p.titulo}</small>{p.cursos.map(c => { const on = f.cursos.includes(c.id), ate = f.prazos[c.id] || ''; return <span key={c.id} className="usr-curso"><label><input type="checkbox" checked={on} onChange={() => matricula(c.id)} />{c.titulo}</label>{on && <label>até<input type="date" aria-label={`Último dia de acesso a ${c.titulo}`} value={ate} onChange={e => prazo(c.id, e.target.value)} />{ate && ate < hoje() && <b>vencido</b>}</label>}</span>; })}</div>)
            : <small>Nenhum curso cadastrado ainda. Crie em Membros, no modo Editar.</small>}
        </div>}
        <label className="usr-op"><input type="checkbox" checked={f.master} disabled={eu} onChange={set('master')} /><span><b>Master</b><small>Administra os usuários e o banco de dados</small></span></label>
        <label className="usr-op"><input type="checkbox" checked={f.bloqueado} disabled={eu} onChange={set('bloqueado')} /><span><b>Bloqueado</b><small>Não consegue entrar; nada do que é dele é apagado</small></span></label>
        {u && !u.verificado && <label className="usr-op"><input type="checkbox" checked={f.verificado} onChange={set('verificado')} /><span><b>Confirmar o e-mail</b><small>Esta pessoa ainda não confirmou o e-mail e por isso não consegue entrar</small></span></label>}
      </fieldset>
      {err && <p className="warn" role="alert">{err}</p>}
      <div className="modal-actions"><button type="button" disabled={busy} onClick={onClose}>Cancelar</button><button className="primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar'}</button></div>
    </Janela>
  );
}

function Excluir({ u, onDeleted, onClose }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const ok = async () => { setBusy(true); try { await call(`${URL_API}/${u.id}`, 'DELETE'); onDeleted(u.id); } catch (e) { setErr(e.message); setBusy(false); } };
  return (
    <Janela titulo="Excluir usuário?" busy={busy} onClose={onClose}>
      <p><b>{u.nome} {u.sobrenome}</b> ({u.email}) perde o acesso, e tudo o que é dele é apagado, inclusive os anexos e para quem tem acesso compartilhado: {plural(u.mapas, 'mapa', 'mapas')}, {plural(u.roadmaps, 'projeto do Roadmap', 'projetos do Roadmap')}, {plural(u.quadros, 'quadro do Kanban', 'quadros do Kanban')} e, na área de membros, matrículas, progresso e comentários.</p>
      <p className="warn">Não dá para desfazer. Para só impedir a entrada, use Bloquear.</p>
      {err && <p className="warn" role="alert">{err}</p>}
      <div className="modal-actions"><button type="button" autoFocus disabled={busy} onClick={onClose}>Cancelar</button><button type="button" className="danger" disabled={busy} onClick={ok}>{busy ? 'Excluindo…' : 'Excluir usuário'}</button></div>
    </Janela>
  );
}

export default function UsersPanel({ user, onClose }) {
  const [lista, setLista] = useState(null), [busca, setBusca] = useState(''), [dlg, setDlg] = useState(null), [err, setErr] = useState(''), [busy, setBusy] = useState(0);
  const ler = useCallback(() => call(URL_API).then(l => { setLista(l); setErr(''); }, e => setErr(e.message)), []);
  useEffect(() => { ler(); }, [ler]);

  const salvo = () => { setDlg(null); ler(); };
  const bloquear = async u => {
    setBusy(u.id); setErr('');
    try { const n = await call(`${URL_API}/${u.id}`, 'PATCH', { bloqueado: !u.bloqueado }); setLista(l => l.map(x => (x.id === n.id ? n : x))); } catch (e) { setErr(e.message); }
    setBusy(0);
  };
  const q = semAcento(busca.trim()), vistos = (lista || []).filter(u => !q || semAcento(`${u.nome} ${u.sobrenome} ${u.email}`).includes(q));

  return (
    <AdminTela titulo="Usuários" erro={err} dialogo={!!dlg} onClose={onClose} cabecalho={<>
        {lista && <span className="dbv-sub">{lista.length}</span>}
        <input type="search" placeholder="Buscar por nome ou e-mail" aria-label="Buscar usuário" value={busca} onChange={e => setBusca(e.target.value)} />
        <button type="button" className="usr-novo" onClick={() => setDlg({ k: 'form' })}>＋ Novo usuário</button>
      </>}>
      <div className="usr-lista">
        {!lista && !err && <p className="dbv-empty">Carregando…</p>}
        {lista && <table>
          <thead><tr><th>Nome</th><th>Telefone</th><th>Ferramentas</th><th>Situação</th><th><span className="usr-so-leitor">Ações</span></th></tr></thead>
          <tbody>{vistos.map(u => {
            const [rotulo, cor] = situacao(u), eu = u.id === user.id, nome = `${u.nome} ${u.sobrenome}`;
            return (
              <tr key={u.id}>
                <td><b>{nome}</b>{u.master && <em>master</em>}{eu && <small> (você)</small>}<div>{u.email}</div></td>
                <td>{u.telefone ? maskPhone(u.telefone) : '—'}</td>
                <td><span className="usr-tags">{FERRAMENTAS.filter(f => u.ferramentas.includes(f.id)).map(f => <i key={f.id} className={f.id}>{f.nome}</i>)}</span></td>
                <td><span className={`usr-sit ${cor}`}>{rotulo}</span></td>
                <td className="usr-ac"><button type="button" aria-label={`Editar ${nome}`} onClick={() => setDlg({ k: 'form', u })}>Editar</button>
                  {!eu && <><button type="button" disabled={busy === u.id} aria-label={`${u.bloqueado ? 'Desbloquear' : 'Bloquear'} ${nome}`} onClick={() => bloquear(u)}>{u.bloqueado ? 'Desbloquear' : 'Bloquear'}</button>
                    <button type="button" className="del" aria-label={`Excluir ${nome}`} onClick={() => setDlg({ k: 'del', u })}>Excluir</button></>}</td>
              </tr>
            );
          })}</tbody>
        </table>}
        {lista && !vistos.length && <p className="dbv-empty">Nenhum usuário encontrado.</p>}
      </div>
      {dlg?.k === 'form' && <Formulario u={dlg.u} eu={dlg.u?.id === user.id} onSaved={salvo} onClose={() => setDlg(null)} />}
      {dlg?.k === 'del' && <Excluir u={dlg.u} onDeleted={salvo} onClose={() => setDlg(null)} />}
    </AdminTela>
  );
}

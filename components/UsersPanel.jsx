'use client';
// Usuários (somente master): lista, criação, edição, bloqueio e exclusão, com as ferramentas que cada pessoa pode abrir.
import { useCallback, useEffect, useState } from 'react';
import { ACESSOS, FERRAMENTAS, PADRAO, ehAluno, nomeFerramenta } from '@/lib/ferramentas';
import { hoje } from '@/lib/membros-core';
import AdminTela, { Janela } from './AdminTela';
import { Field, maskPhone } from './AuthShell';
import { call } from './api';
import Matriculas, { paraEnviar } from './membros/Matriculas';

const URL_API = '/api/admin/usuarios';
const semAcento = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const situacao = u => (u.bloqueado ? ['Bloqueado', 'bad'] : u.verificado ? ['Ativo', 'ok'] : ['E-mail não confirmado', 'pend']);
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

// u vazio = usuário novo · eu: está editando a própria conta
function Formulario({ u, eu, onSaved, onClose }) {
  const [f, setF] = useState(() => ({ nome: u?.nome || '', sobrenome: u?.sobrenome || '', email: u?.email || '', telefone: maskPhone(u?.telefone || ''), whatsapp: maskPhone(u?.whatsapp || ''), aniversario: u?.aniversario || '', ativo: !!u?.ativo, senha: '', confirmar: '', master: !!u?.master, bloqueado: !!u?.bloqueado, verificado: false, ferramentas: u?.ferramentas || PADRAO, cursos: u?.cursos || [], prazos: u?.prazos || {}, smtp: u ? u.smtp : null }));   // smtp nulo: vale a opção das contas novas
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const set = k => e => setF(s => ({ ...s, [k]: e.target.type === 'checkbox' ? e.target.checked : k === 'telefone' || k === 'whatsapp' ? maskPhone(e.target.value) : e.target.value }));
  const alterna = id => setF(s => ({ ...s, ferramentas: s.ferramentas.includes(id) ? s.ferramentas.filter(x => x !== id) : [...new Set([...s.ferramentas, id, ...(id === 'professor' ? ['membros'] : [])])] })), professor = f.ferramentas.includes('professor');
  // perfil Aluno: entra pela Academy. Marcar deixa só ela, e as outras que ele puder usar são marcadas em seguida. Desmarcar devolve as ferramentas de antes
  const aluno = ehAluno(f), [antes, setAntes] = useState(null);
  const alternaAluno = () => { if (aluno) return setF(s => ({ ...s, ferramentas: antes || (s.ferramentas.length > 1 ? s.ferramentas.filter(x => x !== 'membros') : PADRAO) })); setAntes(f.ferramentas); setF(s => ({ ...s, ferramentas: ['membros'] })); };
  const [novas, setNovas] = useState(true); useEffect(() => { if (!u) call('/api/admin/smtp').then(s => setNovas(s.novasContas), () => {}); }, [u]);
  // cursos da Academy, para matricular o aluno
  const naAcademy = !f.master && f.ferramentas.includes('membros'), [projetos, setProjetos] = useState(null);
  useEffect(() => { if (naAcademy && !projetos) Promise.all([call('/api/membros'), call('/api/membros/areas')]).then(([a, areas]) => {
    const de = id => (areas.length > 1 ? areas.find(x => x.id === id)?.nome : '');   // com mais de uma, diz de qual Academy é cada curso
    const com = x => ({ ...x, titulo: [de(x.area ?? x.area_id), x.titulo].filter(Boolean).join(' · ') }); setProjetos(a.map(com));
  }, e => setErr(e.message)); }, [naAcademy, projetos]);
  const salvar = async e => {
    e.preventDefault();
    if (f.senha !== f.confirmar) return setErr('As senhas não conferem');
    if (!f.master && !f.ferramentas.length) return setErr('Escolha ao menos uma ferramenta. Para impedir a entrada, bloqueie o usuário.');
    setBusy(true); setErr('');
    try { onSaved(await call(u ? `${URL_API}/${u.id}` : URL_API, u ? 'PATCH' : 'POST', { ...f, cursos: paraEnviar(f), ativo: aluno ? f.ativo : undefined, telefone: f.telefone.replace(/\D/g, '') })); }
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
          <Field label="WhatsApp (opcional)" type="tel" inputMode="numeric" autoComplete="off" placeholder="(11) 91234-5678" value={f.whatsapp} onChange={set('whatsapp')} />
          <Field label="Aniversário (opcional)" type="date" min="1900-01-01" max={hoje()} value={f.aniversario} onChange={set('aniversario')} />
        </div>
        <div className="auth-row">
          <Field label={u ? 'Nova senha (mín. 8 caracteres)' : 'Senha (mín. 8 caracteres)'} {...senha} value={f.senha} onChange={set('senha')} />
          <Field label="Confirmar senha" {...senha} required={!u || !!f.senha} value={f.confirmar} onChange={set('confirmar')} />
        </div>
        <div className="usr-ferr" role="group" aria-label="Ferramentas que pode acessar">
          <span>Ferramentas que pode acessar{f.master ? <small> · o master acessa todas</small> : aluno && <small> · o aluno entra pela Academy e abre as outras no menu do perfil</small>}</span>
          <div>{FERRAMENTAS.map(x => <label key={x.id}><input type="checkbox" checked={f.master || f.ferramentas.includes(x.id)} disabled={f.master || ((aluno || professor) && x.id === 'membros')} onChange={() => alterna(x.id)} />{(!professor && !f.master && x.acesso) || x.nome}</label>)}</div>
        </div>
        {u?.compradas.length > 0 && <p className="usr-nota">Por compra ativa, também acessa: <b>{u.compradas.map(nomeFerramenta).join(', ')}</b>. Para tirar, cancele a compra no Catalog.</p>}
        {naAcademy && <Matriculas f={f} muda={setF} grupos={projetos} vazio="Nenhum curso cadastrado ainda. Crie na Academy, no modo Editar." />}
        <label className="usr-op"><input type="checkbox" checked={aluno} disabled={f.master} onChange={alternaAluno} /><span><b>Aluno</b><small>Entra direto na Academy em que está inscrito ou, em mais de uma, escolhe ao entrar. Se abrir um link do que não é dele, sai da conta</small></span></label>
        {aluno && <label className="usr-op"><input type="checkbox" checked={f.ativo} onChange={set('ativo')} /><span><b>Aluno ativo</b><small>Todo aluno nasce inativo. Inativo, não abre a Academy e, sem outra ferramenta, não passa do login. Vale para todas as Academies dele</small></span></label>}
        {aluno && <p className="usr-nota">Ele fica inscrito nas Academies dos cursos marcados acima. Sem nenhum curso, entra na sua. Para inscrever em outras, use <b>Funções admin › Academy</b>. As vendas são registradas no <b>Catalog</b> ou em Alunos, na Academy.</p>}
        <label className="usr-op"><input type="checkbox" checked={f.master || professor} disabled={f.master} onChange={() => alterna('professor')} /><span><b>Professor</b><small>Cria e vende cursos e cadastra alunos nas Academies dele. Sempre abre a Academy; marque acima as outras ferramentas</small></span></label>
        {u?.ferramentas.includes('professor') && !professor && !f.master && <p className="usr-nota">Sem o perfil Professor, esta pessoa passa a ser aluna das Academies que gerencia. Para voltar a gerenciar, será preciso vinculá-la de novo.</p>}
        {professor && !f.master && <p className="usr-nota">Para escolher as Academies que esta pessoa gerencia, use <b>Funções admin › Academy</b>.</p>}
        <label className="usr-op"><input type="checkbox" checked={f.master} disabled={eu} onChange={set('master')} /><span><b>Master</b><small>Administra os usuários e o banco de dados</small></span></label>
        <label className="usr-op"><input type="checkbox" checked={f.bloqueado} disabled={eu} onChange={set('bloqueado')} /><span><b>Bloqueado</b><small>Não consegue entrar; nada do que é dele é apagado</small></span></label>
        <label className="usr-op"><input type="checkbox" checked={f.master || (f.smtp ?? novas)} disabled={f.master} onChange={set('smtp')} /><span><b>Usar o SMTP do sistema</b><small>{u?.smtpProprio ? 'Esta pessoa tem um SMTP próprio, que vale no lugar do sistema' : 'Os convites que esta pessoa envia saem pelo e-mail do sistema, enquanto ela não configurar um SMTP próprio'}</small></span></label>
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
      <p><b>{u.nome} {u.sobrenome}</b> ({u.email}) perde o acesso, e tudo o que é dele é apagado, inclusive os anexos e para quem tem acesso compartilhado: {plural(u.mapas, 'mapa', 'mapas')}, {plural(u.roadmaps, 'projeto do Roadmap', 'projetos do Roadmap')}, {plural(u.quadros, 'quadro do Kanban', 'quadros do Kanban')}, {plural(u.paginas, 'landing page', 'landing pages')} (que saem do ar, com os contatos recebidos) e, na Academy, matrículas, progresso e comentários. O registro das compras continua no Catalog.{u.ensina > 0 && <> <b>{plural(u.ensina, 'curso', 'cursos')} que só ele administra não {u.ensina === 1 ? 'é apagado' : 'são apagados'}</b>: você passa a administrar a Academy dele, para nenhum aluno perder o que comprou.</>}</p>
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
                <td><span className="usr-tags">{ehAluno(u) && <i className="membros">Aluno{u.ativo ? '' : ' inativo'}</i>}{ACESSOS.filter(f => (u.ferramentas.includes(f.id) || u.compradas.includes(f.id)) && !(ehAluno(u) && f.id === 'membros')).map(f => <i key={f.id} className={f.id}>{f.nome}</i>)}</span></td>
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

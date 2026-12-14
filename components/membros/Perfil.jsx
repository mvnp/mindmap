'use client';
// Perfil do aluno: conta, dados cadastrais, números, de onde continuar e o tema.
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { andamento, diaBR, duracaoCurta, hoje, retomar } from '@/lib/membros-core';
import { maskPhone } from '../AuthShell';
import { call } from '../api';
import { Barrinha, arquivo } from './Pecas';
import EscolherArea from '../EscolherArea';
import { iniciais, sair, useMembros } from './Shell';

function MeusDados({ dados }) {
  const router = useRouter(), [f, setF] = useState({ ...dados, telefone: maskPhone(dados.telefone), whatsapp: maskPhone(dados.whatsapp) }), [busy, setBusy] = useState(false), [msg, setMsg] = useState(null);
  const campo = (k, rotulo, extra) => <label>{rotulo}<input disabled={busy} value={f[k]} onChange={e => { setMsg(null); setF(s => ({ ...s, [k]: k === 'telefone' || k === 'whatsapp' ? maskPhone(e.target.value) : e.target.value })); }} {...extra} /></label>;
  const salvar = async e => { e.preventDefault(); setBusy(true); setMsg(null); try { await call('/api/membros/perfil', 'PATCH', f); setMsg({ t: 'Dados salvos.' }); router.refresh(); } catch (x) { setMsg({ t: x.message, bad: true }); } setBusy(false); };
  const fone = { type: 'tel', inputMode: 'numeric', placeholder: '(11) 91234-5678' };
  return (
    <section className="mb-painel"><h2>Meus dados</h2>
      <form className="mb-dados" onSubmit={salvar}>
        <div className="mb-cols2">{campo('nome', 'Nome', { required: true, maxLength: 60, autoComplete: 'given-name' })}{campo('sobrenome', 'Sobrenome', { required: true, maxLength: 60, autoComplete: 'family-name' })}</div>
        <div className="mb-cols3">{campo('telefone', 'Telefone', { ...fone, autoComplete: 'tel' })}{campo('whatsapp', 'WhatsApp', fone)}{campo('aniversario', 'Aniversário', { type: 'date', min: '1900-01-01', max: hoje() })}</div>
        <div><button className="mb-btn cor" disabled={busy}>{busy ? 'Salvando…' : 'Salvar'}</button>{msg && <p role={msg.bad ? 'alert' : 'status'} className={msg.bad ? 'bad' : ''}>{msg.t}</p>}</div>
      </form>
    </section>
  );
}

export default function Perfil({ arvore, dados }) {
  const { app, areas, moldura, user, base, tema, setTema } = useMembros();
  const [trocar, setTrocar] = useState(false);
  const meus = arvore.flatMap(p => p.cursos).filter(c => c.liberado), modulos = meus.flatMap(c => c.categorias.flatMap(g => g.modulos.filter(m => !m.bloqueado).map(m => ({ ...m, curso: c }))));
  const aulas = modulos.flatMap(m => m.aulas), geral = andamento(aulas), visto = aulas.reduce((s, a) => s + a.parte * a.duracao, 0);
  const andando = modulos.map(m => ({ ...m, a: andamento(m.aulas) })).filter(m => m.a.visto && m.a.feitas < m.a.total).sort((x, y) => y.a.visto.localeCompare(x.a.visto)).slice(0, 5);
  const numeros = [[meus.length, meus.length === 1 ? 'curso liberado' : 'cursos liberados'], [`${geral.feitas}/${geral.total}`, 'aulas concluídas'], [`${geral.pct}%`, 'do conteúdo concluído'], [visto >= 30 ? duracaoCurta(visto) : '0min', 'de vídeo assistido']];
  return (
    <main className="mb-pagina mb-perfil">
      <header className="mb-painel"><span className="mb-avatar">{iniciais(user.nome)}</span><div><h1>{`${user.nome} ${user.sobrenome}`.trim()}</h1><p>{user.email}</p></div></header>
      <dl className="mb-numeros">{numeros.map(([n, t]) => <div key={t} className="mb-painel"><dd>{n}</dd><dt>{t}</dt></div>)}</dl>
      <section className="mb-painel"><h2>Continue assistindo</h2>
        {!andando.length && <p className="mb-vazio">Nenhum módulo em andamento. <Link href={base}>Escolha por onde começar</Link>.</p>}
        {andando.map(m => <Link key={m.id} className="mb-segue" href={`${retomar(m.aulas).url}#assistir`}><span>{(m.headline || m.capa) && <img src={arquivo(m.headline || m.capa)} alt="" />}</span><div><b>{m.titulo}</b><small>{m.curso.titulo} · {retomar(m.aulas).titulo}</small><Barrinha pct={m.a.pct} /></div><em>{m.a.pct}%</em></Link>)}
      </section>
      {meus.some(c => c.ate) && <section className="mb-painel"><h2>Prazo de acesso</h2><ul className="mb-prazos">{meus.filter(c => c.ate).map(c => <li key={c.id}><Link href={c.url}>{c.titulo}</Link><span>até {diaBR(c.ate)}</span></li>)}</ul></section>}
      <MeusDados dados={dados} />
      <section className="mb-painel"><h2>Tema</h2><div className="mb-modo" role="group" aria-label="Tema">{[['escuro', 'Escuro'], ['claro', 'Claro']].map(([k, t]) => <button key={k} type="button" aria-pressed={tema === k} onClick={() => setTema(k)}>{t}</button>)}</div></section>
      {app && <div className="mb-acoes">
        {areas.length > 1 && (user.master ? <button type="button" className="mb-btn" onClick={() => setTrocar(true)}>Trocar de Academy</button> : <Link className="mb-btn" href="/membros">Trocar de Academy</Link>)}
        <button type="button" className="mb-btn cor" onClick={sair}>Sair da conta</button>
      </div>}
      {trocar && <EscolherArea alvo={moldura} onClose={() => setTrocar(false)} />}
    </main>
  );
}

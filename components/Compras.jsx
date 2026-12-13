'use client';
// Compras: registrar (o que já libera o acesso), cancelar, reativar e mudar a validade. Serve à tela de Alunos, na Academy, e ao Catalog.
import { useCallback, useEffect, useState } from 'react';
import { acessoTexto, agoraBR, centavosDe, diaBR, hoje, precoDe, reais } from '@/lib/membros-core';
import { nomeFerramenta } from '@/lib/ferramentas';
import { call } from './api';
import { Confirm, Modal } from './roadmap/Modals';

const API = '/api/compras';
const emReais = c => (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, useGrouping: false });
export const situacaoDa = c => (!c.ativo ? ['Cancelada', 'bad'] : c.vencida ? ['Vencida', 'pend'] : ['Ativa', 'ok']);
export const validadeDa = c => (c.validade ? `até ${diaBR(c.validade)}` : 'vitalícia');
const libera = (p, cursos) => (p.sistema === 'membros' ? (cursos.length ? `Libera: ${cursos.join(', ')}.` : `Libera ${p.cursos.length} ${p.cursos.length === 1 ? 'curso' : 'cursos'} e ativa o cadastro da pessoa na Academy.`) : `Libera o ${nomeFerramenta(p.sistema)} na conta da pessoa.`);

// aluno: { id, nome } já escolhido ou, sem ele, pessoas: [{ nome, email }] para escolher pelo e-mail · produtos: os que podem ser vendidos · titulos: { id do curso: título }
export function RegistrarCompra({ aluno, pessoas = [], produtos, titulos, onSalvo, onClose }) {
  const vendaveis = produtos.filter(p => p.sistema !== 'membros' || p.cursos.length);
  const doProduto = p => ({ produto: p?.id ?? '', valor: p ? emReais(precoDe(p).final) : '', validade: p?.acesso_dias ? hoje(p.acesso_dias) : '', checkout: p?.checkout || '' });
  const [f, setF] = useState(() => ({ email: '', comprado_em: agoraBR(), transacao: '', ...doProduto(vendaveis.length === 1 ? vendaveis[0] : null) })), [busy, setBusy] = useState(false), [erro, setErro] = useState('');
  const p = vendaveis.find(x => x.id === Number(f.produto)), set = k => e => setF(s => ({ ...s, [k]: e.target.value }));
  const salvar = async e => {
    e.preventDefault(); e.stopPropagation(); setBusy(true); setErro('');
    if (centavosDe(f.valor) === null) { setBusy(false); return setErro('Valor não reconhecido: escreva como 497,00.'); }
    try { onSalvo(await call(API, 'POST', { ...f, aluno: aluno?.id })); } catch (x) { setErro(x.message); setBusy(false); }
  };
  return (
    <Modal title={aluno ? `Registrar compra de ${aluno.nome}` : 'Registrar compra'} onClose={onClose} busy={busy} wide className="mb-modal">
      <form className="mb-aluno-f" onSubmit={salvar}>
        <div className="rm-form mb-form">
          {!aluno && <label>Quem comprou<input type="email" required autoFocus list="cmp-pessoas" autoComplete="off" placeholder="E-mail da conta" disabled={busy} value={f.email} onChange={set('email')} /><datalist id="cmp-pessoas">{pessoas.map(u => <option key={u.email} value={u.email}>{u.nome}</option>)}</datalist></label>}
          <label>O que comprou<select required autoFocus={!!aluno} disabled={busy} value={f.produto} onChange={e => setF(s => ({ ...s, ...doProduto(vendaveis.find(x => x.id === Number(e.target.value))) }))}>
            <option value="">Escolha o produto</option>{vendaveis.map(x => <option key={x.id} value={x.id}>{x.titulo}{x.sistema === 'membros' ? (x.academy ? ` · ${x.academy}` : '') : ` · ${nomeFerramenta(x.sistema)}`}{x.ativo ? '' : ' (inativo)'}</option>)}</select>
            {p && <small>{libera(p, titulos ? p.cursos.map(c => titulos[c]).filter(Boolean) : [])}</small>}{!vendaveis.length && <small>Nenhum produto para vender ainda. Cadastre um em Produtos.</small>}</label>
          <div className="mb-cols3">
            <label>Data da compra<input type="datetime-local" required max={agoraBR()} disabled={busy} value={f.comprado_em} onChange={set('comprado_em')} /></label>
            <label>Valor pago (R$)<input inputMode="decimal" required maxLength={16} disabled={busy} value={f.valor} onChange={set('valor')} /></label>
            <label>Validade<input type="date" disabled={busy} value={f.validade} onChange={set('validade')} /><small>{f.validade ? 'Último dia de acesso' : 'Em branco: vitalícia'}{p && ` · o produto dá ${acessoTexto(p.acesso_dias).toLowerCase()}`}</small></label>
          </div>
          <div className="mb-cols2">
            <label>Código da compra<input maxLength={120} autoComplete="off" disabled={busy} value={f.transacao} onChange={set('transacao')} placeholder="O da plataforma de pagamento" /><small>Opcional. Evita registrar a mesma compra duas vezes.</small></label>
            <label>Link do checkout<input inputMode="url" maxLength={500} disabled={busy} value={f.checkout} onChange={set('checkout')} /></label>
          </div>
        </div>
        {erro && <p className="warn" role="alert">{erro}</p>}
        <div className="modal-actions"><button type="button" disabled={busy} onClick={onClose}>Cancelar</button><button className="primary" disabled={busy || !p}>{busy ? 'Salvando…' : 'Confirmar compra'}</button></div>
      </form>
    </Modal>
  );
}

export function ValidadeModal({ c, onSalvo, onClose }) {
  const [v, setV] = useState(c.validade || ''), [busy, setBusy] = useState(false), [erro, setErro] = useState('');
  const salvar = async e => { e.preventDefault(); e.stopPropagation(); setBusy(true); try { onSalvo(await call(`${API}/${c.id}`, 'PATCH', { validade: v })); } catch (x) { setErro(x.message); setBusy(false); } };
  return (
    <Modal title="Validade da compra" onClose={onClose} busy={busy}>
      <form className="rm-form" onSubmit={salvar}><label>Último dia de acesso a “{c.produto}”<input type="date" autoFocus disabled={busy} value={v} onChange={e => setV(e.target.value)} /><small>Em branco, o acesso é vitalício.</small></label>
        {erro && <p className="warn" role="alert">{erro}</p>}
        <div className="modal-actions"><button type="button" disabled={busy} onClick={onClose}>Cancelar</button><button className="primary" disabled={busy}>Salvar</button></div></form>
    </Modal>
  );
}
export const CancelarCompra = ({ c, onSalvo, onClose }) => <Confirm title="Cancelar a compra?" label="Cancelar a compra" onClose={onClose} onConfirm={async () => onSalvo(await call(`${API}/${c.id}`, 'PATCH', { ativo: false }))}
  text={`${c.comprador} perde o acesso que veio de “${c.produto}”. O que a pessoa já tinha antes, ou tem por outra compra, continua. O registro fica guardado, e dá para reativar.`} />;
export const reativar = c => call(`${API}/${c.id}`, 'PATCH', { ativo: true });

// as compras de um aluno nesta Academy
export function ComprasDoAluno({ aluno, area, produtos, titulos, onMudou, onClose }) {
  const [l, setL] = useState(null), [erro, setErro] = useState(''), [dlg, setDlg] = useState(null), [busy, setBusy] = useState(0);
  const ler = useCallback(() => call(`${API}?area=${area.id}&aluno=${aluno.id}`).then(setL, e => setErro(e.message)), [area.id, aluno.id]);
  useEffect(() => { ler(); }, [ler]);
  const salvo = () => { setDlg(null); ler(); onMudou(); };
  if (dlg?.k === 'nova') return <RegistrarCompra aluno={aluno} produtos={produtos} titulos={titulos} onSalvo={salvo} onClose={() => setDlg(null)} />;
  if (dlg?.k === 'validade') return <ValidadeModal c={dlg.c} onSalvo={salvo} onClose={() => setDlg(null)} />;
  if (dlg?.k === 'cancelar') return <CancelarCompra c={dlg.c} onSalvo={onMudou} onClose={() => { setDlg(null); ler(); }} />;
  return (
    <Modal title={`Compras de ${aluno.nome}`} onClose={onClose} wide className="mb-modal">
      <div className="cmp-lista">
        {!l && !erro && <p>Carregando…</p>}{l && !l.length && <p>Nenhuma compra registrada nesta Academy.</p>}
        {l?.map(c => { const [s, cor] = situacaoDa(c); return (
          <section key={c.id} aria-label={c.produto}>
            <div><b>{c.produto}</b> <i className={`cmp-sit ${cor}`}>{s}</i><small>{diaBR(c.comprado_em)} · {reais(c.valor)} · {validadeDa(c)}{c.transacao && ` · código ${c.transacao}`}</small>
              {c.cursos.length > 0 && <small>{c.cursos.map(x => x.titulo).join(', ')}</small>}{c.caracteristicas.length > 0 && <small>{c.caracteristicas.map(x => (x.valor ? `${x.nome}: ${x.valor}` : x.nome)).join(' · ')}</small>}</div>
            <span><button type="button" onClick={() => setDlg({ k: 'validade', c })}>Validade</button>
              {c.ativo ? <button type="button" onClick={() => setDlg({ k: 'cancelar', c })}>Cancelar</button> : <button type="button" disabled={busy === c.id} onClick={async () => { setBusy(c.id); try { await reativar(c); salvo(); } catch (e) { setErro(e.message); } setBusy(0); }}>Reativar</button>}</span>
          </section>); })}
      </div>
      {erro && <p className="warn" role="alert">{erro}</p>}
      <div className="modal-actions"><button type="button" onClick={onClose}>Fechar</button><button type="button" className="primary" onClick={() => setDlg({ k: 'nova' })}>Registrar compra</button></div>
    </Modal>
  );
}

'use client';
// Janelas de lista da landing page aberta: seções, versões e contatos recebidos.
import { useCallback, useEffect, useState } from 'react';
import { call } from '../api';
import { Modal } from '../roadmap/Modals';
import { API } from './Modais';

const quando = t => new Date(`${t.replace(' ', 'T')}Z`).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
function useAcao() {
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const run = async fn => { setBusy(true); setErr(''); try { await fn(); } catch (e) { setErr(e.message); } setBusy(false); };
  return { busy, err, run, setErr };
}

// onPagina(página, âncora?) atualiza a tela · onEditar(seção) põe a seção em foco e abre o chat
export function SecoesModal({ pagina, travado, onPagina, onEditar, onClose }) {
  const { busy, err, run } = useAcao(), [del, setDel] = useState(null), url = `${API}/${pagina.id}/secoes`, l = pagina.secoes;
  const mover = (i, d) => run(async () => { const ids = l.map(s => s.id); [ids[i], ids[i + d]] = [ids[i + d], ids[i]]; onPagina(await call(url, 'PUT', { ids })); });
  // antes de excluir, guarda uma versão: dá para recuperar em "Versões"
  const excluir = s => (del !== s.id ? setDel(s.id) : run(async () => { await call(`${API}/${pagina.id}/versoes`, 'POST', { rotulo: `Antes de excluir “${s.nome}”` }); onPagina(await call(`${url}/${s.id}`, 'DELETE')); setDel(null); }));
  const off = busy || travado;
  return (
    <Modal title="Seções da página" onClose={onClose} busy={busy} wide>
      <ol className="lp-secs">
        {l.map((s, i) => (
          <li key={s.id} className={s.ativo ? '' : 'off'}>
            <span className="mv"><button type="button" disabled={off || !i} aria-label={`Subir ${s.nome}`} title="Subir" onClick={() => mover(i, -1)}>↑</button><button type="button" disabled={off || i === l.length - 1} aria-label={`Descer ${s.nome}`} title="Descer" onClick={() => mover(i, 1)}>↓</button></span>
            <span className="nm"><b>{s.nome}</b><small>{!s.html ? 'Vazia' : s.ativo ? `#${s.ancora}` : 'Oculta'}</small></span>
            <button type="button" className="rm-btn" disabled={off} onClick={() => { onEditar(s); onClose(); }}>✦ Editar com IA</button>
            <button type="button" className="rm-btn" disabled={off} onClick={() => run(async () => onPagina(await call(`${url}/${s.id}`, 'PATCH', { ativo: !s.ativo }), s.ancora))}>{s.ativo ? 'Ocultar' : 'Mostrar'}</button>
            <button type="button" className="rm-btn" disabled={off} onClick={() => excluir(s)}>{del === s.id ? 'Confirmar?' : 'Excluir'}</button>
          </li>
        ))}
      </ol>
      {!l.length && <p className="ct-hint">Nenhuma seção ainda. Marque as que você quer em “Editar”.</p>}
      {err && <p className="warn" role="alert">{err}</p>}
    </Modal>
  );
}

export function VersoesModal({ pagina, onPagina, onClose }) {
  const { busy, err, run, setErr } = useAcao(), [l, setL] = useState(null), url = `${API}/${pagina.id}/versoes`;
  const ler = useCallback(() => call(url).then(setL, e => setErr(e.message)), [url, setErr]);
  useEffect(() => { ler(); }, [ler]);
  return (
    <Modal title="Versões da página" onClose={onClose} busy={busy} wide>
      <p className="ct-hint">O sistema guarda a página antes de cada pedido à IA e de cada edição no código, até 30 versões. Restaurar troca as seções, o estilo e as notas. O que está na tela agora também vira uma versão.</p>
      <ol className="lp-secs">{l?.map(v => <li key={v.id}><span className="nm"><b>{quando(v.created_at)}</b><small>{v.rotulo}</small></span><button type="button" className="rm-btn" disabled={busy} onClick={() => run(async () => { onPagina(await call(`${url}/${v.id}`, 'POST', {})); await ler(); })}>Restaurar</button></li>)}</ol>
      {l && !l.length && <p className="ct-hint">Nenhuma versão guardada ainda.</p>}
      {err && <p className="warn" role="alert">{err}</p>}
    </Modal>
  );
}

export function ContatosModal({ pagina, onMudou, onClose }) {
  const { busy, err, run, setErr } = useAcao(), [l, setL] = useState(null), [del, setDel] = useState(null), url = `${API}/${pagina.id}/contatos`;
  // abrir a lista marca tudo como lido; os novos continuam destacados até fechar
  useEffect(() => { let vivo = true; (async () => { try { const x = await call(url); if (!vivo) return; setL(x); if (x.some(c => !c.lido)) { await call(url, 'PUT', {}); await onMudou(); } } catch (e) { if (vivo) setErr(e.message); } })(); return () => { vivo = false; }; }, [url, onMudou, setErr]);
  const excluir = c => (del !== c.id ? setDel(c.id) : run(async () => { await call(`${url}/${c.id}`, 'DELETE'); setL(x => x.filter(y => y.id !== c.id)); setDel(null); await onMudou(); }));
  return (
    <Modal title="Contatos recebidos" onClose={onClose} busy={busy} wide className="lp-larga">
      {l?.length > 0 && <div className="lp-cont-h"><span>{pagina.contatos > l.length ? `Os ${l.length} mais recentes de ${pagina.contatos}` : `${l.length} ${l.length === 1 ? 'contato' : 'contatos'}`}</span><a className="rm-btn" href={`${url}/csv`} download>Baixar planilha (CSV)</a></div>}
      {l?.length > 0 && <div className="lp-cont"><table><thead><tr><th>Data</th><th>Nome</th><th>E-mail</th><th>Telefone</th><th>Outros campos</th><th><span className="usr-so-leitor">Ações</span></th></tr></thead>
        <tbody>{l.map(c => <tr key={c.id} className={c.lido ? '' : 'novo'}><td>{quando(c.created_at)}</td><td>{c.nome || '—'}</td><td>{c.email ? <a href={`mailto:${c.email}`}>{c.email}</a> : '—'}</td><td>{c.telefone || '—'}</td>
          <td>{Object.entries(c.dados).map(([k, v]) => <div key={k}><b>{k}:</b> {v}</div>)}</td><td><button type="button" className="rm-btn" disabled={busy} onClick={() => excluir(c)}>{del === c.id ? 'Confirmar?' : 'Excluir'}</button></td></tr>)}</tbody></table></div>}
      {l && !l.length && <p className="ct-hint">Nenhum contato ainda. Os envios dos formulários da página publicada aparecem aqui.</p>}
      {err && <p className="warn" role="alert">{err}</p>}
    </Modal>
  );
}

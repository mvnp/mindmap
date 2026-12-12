'use client';
// Saldo de IA (somente master): quanto resta de Claude e Codex, descontando o custo dos prompts registrados no sistema.
import { useCallback, useEffect, useState } from 'react';
import AdminTela, { Janela } from './AdminTela';
import { Field } from './AuthShell';
import { call } from './api';

const URL_API = '/api/admin/saldo';
// centavos; gasto pequeno demais para aparecer em centavos ganha mais casas
const usd = v => { const a = Math.abs(v), casas = a >= 0.00005 && a < 0.1 ? 4 : 2; return `${v <= -0.00005 ? '−' : ''}US$ ${a.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })}`; };
const quando = t => new Date(`${t.replace(' ', 'T')}Z`).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const prompts = n => `${n} ${n === 1 ? 'prompt' : 'prompts'}`;

// p: provedor · tipo: 'saldo' ou 'lancamento'
function Formulario({ p, tipo, onSaved, onClose }) {
  const [f, setF] = useState({ valor: '', observacao: '', desde: '', gasto: false }), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const set = k => e => setF(s => ({ ...s, [k]: e.target.value })), saldo = tipo === 'saldo';
  const salvar = async e => {
    e.preventDefault(); setBusy(true); setErr('');
    const valor = Number(f.valor);
    try { onSaved(await call(URL_API, 'POST', { provedor: p.id, tipo, valor: f.gasto ? -valor : valor, observacao: f.observacao, desde: f.desde ? new Date(f.desde).toISOString() : undefined })); }
    catch (x) { setErr(x.message); setBusy(false); }
  };
  return (
    <Janela titulo={saldo ? `Informar saldo · ${p.nome}` : `Recarga ou gasto · ${p.nome}`} busy={busy} onClose={onClose} onSubmit={salvar}>
      <fieldset disabled={busy}>
        {saldo ? <p>Digite o saldo que aparece na sua conta do provedor. A conta recomeça deste valor: só os prompts feitos a partir da data abaixo serão descontados.</p>
          : <div className="usr-ferr" role="radiogroup" aria-label="O que lançar"><div>
            <label><input type="radio" name="sinal" checked={!f.gasto} onChange={() => setF(s => ({ ...s, gasto: false }))} />Recarga (soma)</label>
            <label><input type="radio" name="sinal" checked={f.gasto} onChange={() => setF(s => ({ ...s, gasto: true }))} />Gasto fora do sistema (desconta)</label>
          </div></div>}
        <div className="auth-row">
          <Field label="Valor em dólares (US$)" type="number" inputMode="decimal" step="0.01" min={saldo ? 0 : 0.01} max={1000000} required autoFocus value={f.valor} onChange={set('valor')} />
          {saldo && <Field label="Contar prompts desde (em branco: agora)" type="datetime-local" value={f.desde} onChange={set('desde')} />}
        </div>
        <Field label="Observação (opcional)" maxLength={200} autoComplete="off" value={f.observacao} onChange={set('observacao')} />
      </fieldset>
      {err && <p className="warn" role="alert">{err}</p>}
      <div className="modal-actions"><button type="button" disabled={busy} onClick={onClose}>Cancelar</button><button className="primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar'}</button></div>
    </Janela>
  );
}

function Apagar({ h, nome, onSaved, onClose }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const ok = async () => { setBusy(true); try { onSaved(await call(`${URL_API}/${h.id}`, 'DELETE')); } catch (e) { setErr(e.message); setBusy(false); } };
  return (
    <Janela titulo="Apagar este registro?" busy={busy} onClose={onClose}>
      <p>{h.tipo === 'saldo' ? 'Saldo informado' : 'Lançamento'} de <b>{usd(h.valor_usd)}</b> em {nome}. O saldo restante é recalculado sem ele{h.tipo === 'saldo' ? ', a partir do saldo informado antes, se houver' : ''}.</p>
      {err && <p className="warn" role="alert">{err}</p>}
      <div className="modal-actions"><button type="button" autoFocus disabled={busy} onClick={onClose}>Cancelar</button><button type="button" className="danger" disabled={busy} onClick={ok}>{busy ? 'Apagando…' : 'Apagar'}</button></div>
    </Janela>
  );
}

function Provedor({ p, abrir }) {
  const informado = p.restante !== null;
  return (
    <section className="sld-p" aria-label={p.nome}>
      <h3>{p.nome}</h3>
      {informado ? <>
        <p className={`sld-v${p.restante <= 0 ? ' neg' : ''}`}>{usd(p.restante)}</p>
        <dl>
          <dt>Saldo informado em {quando(p.desde)}</dt><dd>{usd(p.inicial)}</dd>
          {p.lancamentos !== 0 && <><dt>Recargas e outros gastos</dt><dd>{usd(p.lancamentos)}</dd></>}
          <dt>{prompts(p.prompts)} desde então</dt><dd>{usd(-p.gasto)}</dd>
        </dl>
      </> : <p className="sld-n">Informe o saldo da conta para saber quanto resta.{p.prompts > 0 && ` Até hoje o sistema registrou ${prompts(p.prompts)}, ${usd(p.gasto)}.`}</p>}
      {p.id === 'codex' && !p.prompts && <p className="sld-n">O sistema ainda não envia prompts ao Codex. Para este saldo baixar, lance os gastos à mão ou informe o saldo de novo.</p>}
      <div className="sld-b"><button type="button" className={informado ? '' : 'p'} onClick={() => abrir({ k: 'form', p, tipo: 'saldo' })}>{informado ? 'Atualizar saldo' : 'Informar saldo'}</button>
        {informado && <button type="button" onClick={() => abrir({ k: 'form', p, tipo: 'lancamento' })}>Lançar recarga ou gasto</button>}</div>
    </section>
  );
}

export default function SaldoPanel({ onClose }) {
  const [d, setD] = useState(null), [dlg, setDlg] = useState(null), [err, setErr] = useState(''), [lendo, setLendo] = useState(true);
  const ler = useCallback(() => { setLendo(true); return call(URL_API).then(x => { setD(x); setErr(''); }, e => setErr(e.message)).finally(() => setLendo(false)); }, []);
  useEffect(() => { ler(); }, [ler]);
  const salvo = x => { setD(x); setDlg(null); }, fechar = () => setDlg(null);
  const nomes = Object.fromEntries((d?.provedores || []).map(p => [p.id, p.nome])), falta = d?.provedores.filter(p => p.restante === null).map(p => p.nome) || [];
  const gastos = (d?.provedores || []).flatMap(p => p.detalhes);
  return (
    <AdminTela titulo="Saldo de IA" erro={err} dialogo={!!dlg} onClose={onClose} cabecalho={<button type="button" className="dbv-close sld-ler" disabled={lendo} onClick={ler}>{lendo ? 'Lendo…' : 'Recalcular'}</button>}>
      <div className="usr-lista sld">
        {!d && !err && <p className="dbv-empty">Carregando…</p>}
        {d && <>
          <div className="sld-t"><span>Saldo total restante</span><b className={`sld-v${d.restante !== null && d.restante <= 0 ? ' neg' : ''}`}>{d.restante === null ? '—' : usd(d.restante)}</b>
            {d.restante !== null && falta.length > 0 && <small>Sem contar {falta.join(' e ')}: saldo não informado</small>}</div>
          <div className="sld-ps">{d.provedores.map(p => <Provedor key={p.id} p={p} abrir={setDlg} />)}</div>
          <p className="sld-n">O gasto é a soma do custo dos prompts de todos os usuários, calculado pelos tokens e pela tabela de preços do provedor. É uma estimativa: quando divergir da conta, atualize o saldo. Prompts de quem usa uma chave de API de outra conta também entram na soma.</p>
          <h4>Gasto por pessoa</h4>
          {gastos.length ? <table><thead><tr><th>Pessoa</th><th>Modelo</th><th className="n">Prompts</th><th className="n">Custo</th></tr></thead>
            <tbody>{gastos.map(g => <tr key={`${g.user_id}-${g.model}`}><td><b>{g.nome}</b></td><td>{g.model}</td><td className="n">{g.prompts}</td><td className="n">{usd(g.custo)}</td></tr>)}</tbody></table> : <p className="sld-n">Nenhum prompt no período.</p>}
          <h4>Saldos e lançamentos</h4>
          {d.historico.length ? <table><thead><tr><th>Data</th><th>Registro</th><th>Observação</th><th className="n">Valor</th><th><span className="usr-so-leitor">Ações</span></th></tr></thead>
            <tbody>{d.historico.map(h => <tr key={h.id}><td>{quando(h.desde)}</td><td><b>{nomes[h.provedor]}</b> · {h.tipo === 'saldo' ? 'saldo informado' : h.valor_usd > 0 ? 'recarga' : 'gasto'}</td>
              <td title={h.observacao || undefined}>{h.observacao || '—'}{h.por && <small> · por {h.por}</small>}</td><td className="n">{usd(h.valor_usd)}</td><td className="usr-ac"><button type="button" className="del" aria-label={`Apagar registro de ${usd(h.valor_usd)} em ${nomes[h.provedor]}`} onClick={() => setDlg({ k: 'del', h })}>Apagar</button></td></tr>)}</tbody></table>
            : <p className="sld-n">Nada informado ainda.</p>}
        </>}
      </div>
      {dlg?.k === 'form' && <Formulario p={dlg.p} tipo={dlg.tipo} onSaved={salvo} onClose={fechar} />}
      {dlg?.k === 'del' && <Apagar h={dlg.h} nome={nomes[dlg.h.provedor]} onSaved={salvo} onClose={fechar} />}
    </AdminTela>
  );
}

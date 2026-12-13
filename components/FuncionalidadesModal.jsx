'use client';
// Funções admin › Funcionalidades: exportar e importar as listas de funcionalidades futuras de cada ferramenta.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Janela, Solta } from './AdminTela';
import { call } from './api';

const API = '/api/admin/funcionalidades';
export const MUDOU = 'mm:funcionalidades';   // avisa os painéis abertos para reler a lista

export default function FuncionalidadesModal({ onClose }) {
  const [lista, setLista] = useState(null), [arq, setArq] = useState(null);   // arq: { nome, texto, previa, feito }
  const [erro, setErro] = useState(''), [busy, setBusy] = useState(false), input = useRef(null);
  const ler = useCallback(() => call(API).then(setLista, e => setErro(e.message)), []);
  useEffect(() => { ler(); }, [ler]);

  const enviar = async (texto, previa) => {
    const r = await fetch(`${API}${previa ? '?previa=1' : ''}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: texto }), d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'Não foi possível ler o arquivo.'); return d;
  };
  const lancar = async fn => { setBusy(true); setErro(''); try { await fn(); } catch (e) { setErro(e.message); } setBusy(false); };
  const escolher = e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) lancar(async () => { setArq(null); const texto = await f.text(); setArq({ nome: f.name, texto, previa: await enviar(texto, true) }); }); };
  const importar = () => lancar(async () => { const feito = await enviar(arq.texto); setArq({ nome: arq.nome, feito }); await ler(); window.dispatchEvent(new Event(MUDOU)); });
  const soma = (l, k) => l.reduce((s, x) => s + x[k], 0), conta = arq?.previa || arq?.feito, muda = conta ? soma(conta, 'novas') + soma(conta, 'atualizadas') : 0;
  const repetidas = conta ? conta.flatMap(c => c.repetidas.map(x => ({ ...x, onde: c.nome }))) : [];

  return (
    <Solta onEsc={() => !busy && onClose()}>
      <Janela titulo="Funcionalidades" busy={busy} onClose={onClose}>
        <p>As listas que aparecem no painel da direita de cada ferramenta. A de segurança é uma só para o sistema inteiro, e só o master vê.</p>
        {!lista && !erro && <p>Carregando…</p>}
        {lista && <table className="fnc"><thead><tr><th>Ferramenta</th>{conta ? <><th>Novas</th><th>Atualizadas</th><th>Sem mudança</th><th>Repetidas</th></> : <><th>Futuras</th><th>Feitas</th><th>Total</th></>}</tr></thead>
          <tbody>{(conta || lista).map(f => <tr key={f.id}><td>{f.nome}</td>{(conta ? [f.novas, f.atualizadas, f.iguais, f.repetidas.length] : [f.total - f.feitas, f.feitas, f.total]).map((n, i) => <td key={i}>{n}</td>)}</tr>)}</tbody></table>}
        {arq?.previa && <p>{muda ? <>O que <b>{arq.nome}</b> vai mudar. Nada é apagado, e o que já está marcado como feito continua marcado.</> : <>Tudo o que há em <b>{arq.nome}</b> já está aqui.</>}</p>}
        {repetidas.length > 0 && <details className="fnc-rep"><summary>{repetidas.length === 1 ? '1 repetida fica de fora' : `${repetidas.length} repetidas ficam de fora`}</summary>
          <ul>{repetidas.map((x, i) => <li key={i}><b>{x.titulo}</b> ({x.onde}): {x.motivo}{x.titulo !== x.de && <> de “{x.de}”</>}</li>)}</ul></details>}
        {arq?.feito && <p role="status"><b>Importação concluída.</b> {soma(arq.feito, 'novas')} incluídas e {soma(arq.feito, 'atualizadas')} atualizadas.</p>}
        {erro && <p className="warn" role="alert">{erro}</p>}
        <input ref={input} type="file" accept=".json,application/json" hidden onChange={escolher} />
        <div className="modal-actions">
          {arq?.previa ? <><button type="button" disabled={busy} onClick={() => setArq(null)}>Cancelar</button><button type="button" className="primary" disabled={busy || !muda} onClick={importar}>{busy ? 'Importando…' : 'Importar'}</button></>
            : <><a className="btn" href={`${API}?arquivo=1`} download>⬇ Exportar</a><a className="btn" href={`${API}?arquivo=seguranca`} download title="Sai num arquivo à parte: ele diz o que ainda falta proteger. Não publique.">⬇ Exportar segurança</a><button type="button" disabled={busy} onClick={() => input.current.click()}>{busy ? 'Lendo…' : '⬆ Importar arquivo'}</button><button type="button" className="primary" disabled={busy} onClick={onClose}>Fechar</button></>}
        </div>
      </Janela>
    </Solta>
  );
}

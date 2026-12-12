'use client';
// "Gerar prompt": a IA escreve o prompt de uma imagem, a capa deste roteiro, e copia para colar em outra IA.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { copyLater, copyText } from '../clipboard';
import { Modal } from './Modals';

const TIPOS = [['youtube', 'Capa YouTube'], ['reels', 'Instagram Reels']];

// antes(): salva o que está pendente, para a IA ler o texto atual
export default function CoverPrompt({ itemId, call, antes, disabled, onError, onConfig }) {
  const [busy, setBusy] = useState(false), [res, setRes] = useState(null), [copiado, setCopiado] = useState(''), [texto, setTexto] = useState('');   // copiado: '' | 'sim' | 'nao' | 'editado'
  const ac = useRef(null);
  useEffect(() => () => ac.current?.abort(), []);

  const gerar = async tipo => {
    const c = new AbortController(); ac.current = c; setBusy(true); onError('');
    const pedido = (async () => { await antes(); return call(`/api/roadmap/itens/${itemId}/prompt`, 'POST', { tipo }, { signal: c.signal }); })();
    try {
      const ok = await copyLater(pedido.then(r => r.texto)), r = await pedido;
      if (!c.signal.aborted) { setCopiado(ok ? 'sim' : 'nao'); setTexto(r.texto); setRes(r); }
    } catch (e) { if (!c.signal.aborted) onError(`Não foi possível gerar o prompt: ${e.message}`); }
    if (!c.signal.aborted) setBusy(false);
  };
  return (
    <>
      <select className="rm-btn rm-gp" value="" disabled={disabled || busy} aria-busy={busy} aria-label="Gerar prompt de capa" title="Escreve o prompt da imagem da capa, no estilo do design prompt do projeto, e copia" onChange={e => gerar(e.target.value)}>
        <option value="" disabled hidden>{busy ? 'Gerando…' : 'Gerar prompt'}</option>
        {TIPOS.map(([v, nome]) => <option key={v} value={v}>{nome}</option>)}
      </select>
      {res && createPortal(
        <Modal title={`Prompt: ${res.nome}`} onClose={() => setRes(null)} wide>
          <p className={`rm-copied${copiado === 'sim' ? '' : ' no'}`} role="status">{{ sim: '✓ Copiado. Cole na IA que gera a imagem.', nao: 'O navegador não deixou copiar sozinho. Clique em Copiar.', editado: 'Você mudou o texto. Clique em Copiar para levar a versão nova.' }[copiado]}</p>
          {!res.temDesign && <p className="rm-copied no">Este projeto ainda não tem design prompt, então a IA escolheu o estilo. <button type="button" onClick={() => { setRes(null); onConfig(); }}>Cadastrar</button></p>}
          <div className="rm-form"><textarea rows={14} value={texto} aria-label="Prompt completo" onChange={e => { setTexto(e.target.value); setCopiado('editado'); }} /></div>
          <div className="modal-actions">
            <button type="button" onClick={() => setRes(null)}>Fechar</button>
            <button type="button" className="primary" onClick={async () => setCopiado(await copyText(texto) ? 'sim' : 'nao')}>Copiar</button>
          </div>
        </Modal>, document.body)}
    </>
  );
}

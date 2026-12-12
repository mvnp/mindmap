'use client';
// Importar projeto: lê o arquivo de "Exportar projeto" e cria um projeto novo. Os textos vão em um envio só e os anexos depois,
// um por vez, para um arquivo grande recusado pelo servidor não derrubar o resto.
import { useEffect, useRef, useState } from 'react';
import { Modal } from './Modals';

const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

export default function ImportProject({ call, onDone, onClose }) {
  const [passo, setPasso] = useState(''), [erro, setErro] = useState(''), [fim, setFim] = useState(null);   // fim: { nome, total, falhas }
  const input = useRef(null);
  useEffect(() => { input.current?.focus(); }, []);

  const importar = async file => {
    setErro(''); setPasso('Lendo o arquivo…');
    try {
      let d;
      try { d = JSON.parse(await file.text()); } catch { throw new Error('Este arquivo não é um projeto do Roadmap.'); }
      setPasso('Criando o projeto…');
      const itens = Array.isArray(d?.itens) ? d.itens : [];
      const p = await call('/api/roadmap/projetos/importar', 'POST', { ...d, itens: itens.map(({ arquivos, ...i }) => i) });
      const anexos = itens.flatMap((i, k) => (i.arquivos || []).map(a => ({ ...a, item: p.itens[k], titulo: i.titulo }))), falhas = [];
      for (const [k, a] of anexos.entries()) {
        setPasso(`Enviando anexos: ${k + 1} de ${anexos.length}…`);
        try { const fd = new FormData(); fd.append('arquivos', new Blob([bytes(a.dados)], { type: a.mime }), a.nome); await call(`/api/roadmap/itens/${a.item}/arquivos`, 'POST', fd); }
        catch (e) { falhas.push(`${a.nome} (em “${a.titulo}”): ${e.message === 'erro 413' ? 'o servidor recusou pelo tamanho' : e.message}`); }
      }
      await onDone(p.id);
      setFim({ nome: p.nome, total: itens.length, anexos: anexos.length - falhas.length, falhas });
    } catch (e) { setErro(e.message); }
    setPasso('');
  };
  return (
    <Modal title="Importar projeto" onClose={onClose} busy={!!passo}>
      {fim ? <>
        <p className="rm-copied" role="status">✓ “{fim.nome}” importado: {fim.total} roteiro(s) e {fim.anexos} anexo(s).</p>
        {fim.falhas.length > 0 && <div className="rm-copied no">Estes anexos não entraram. Adicione-os no roteiro:<ul>{fim.falhas.map(f => <li key={f}>{f}</li>)}</ul></div>}
        <p>O token da API não vai no arquivo. Para usar a IA, cadastre-o em Configurar.</p>
        <div className="modal-actions"><button type="button" autoFocus className="primary" onClick={onClose}>Abrir projeto</button></div>
      </> : <>
        <p>Escolha o arquivo gerado em “Exportar”, na página do projeto. Um projeto novo é criado; nada do que já existe é alterado.</p>
        <input ref={input} type="file" accept=".json,application/json" aria-label="Arquivo do projeto" disabled={!!passo} onChange={e => { const f = e.target.files[0]; if (f) importar(f); e.target.value = ''; }} />
        {passo && <p role="status">{passo}</p>}
        {erro && <p className="warn" role="alert">{erro}</p>}
        <div className="modal-actions"><button type="button" disabled={!!passo} onClick={onClose}>Cancelar</button></div>
      </>}
    </Modal>
  );
}

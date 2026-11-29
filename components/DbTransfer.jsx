'use client';
import { useEffect, useRef, useState } from 'react';

const size = n => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

// Botões Exportar / Importar do visualizador do banco. A importação pede confirmação num modal (substitui todos os dados).
export default function DbTransfer({ onError }) {
  const [exporting, setExporting] = useState(false);
  const [dlg, setDlg] = useState(null);   // { file, busy, err, done }
  const input = useRef(null);

  // Esc fecha o modal (e não o visualizador); durante a importação e depois dela o modal fica
  useEffect(() => {
    if (!dlg) return undefined;
    const onKey = e => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      if (!dlg.busy && !dlg.done) setDlg(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [dlg]);

  const exportDb = async () => {
    setExporting(true); onError('');
    try {
      const r = await fetch('/api/admin/database');
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(await r.blob());
      a.download = r.headers.get('content-disposition')?.match(/filename="([^"]+)"/)?.[1] || 'mindmap.db';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch (e) { onError(e.message || 'Não foi possível exportar o banco'); }
    setExporting(false);
  };

  const pick = e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) setDlg({ file }); };

  const importDb = async () => {
    const { file } = dlg;
    setDlg({ file, busy: true });
    try {
      const r = await fetch('/api/admin/database', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: file });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return setDlg({ file, err: d.error || 'Não foi possível importar o banco' });
      setDlg({ file, done: d });
    } catch { setDlg({ file, err: 'Falha de conexão. Recarregue a página e confira o banco antes de tentar de novo.' }); }
  };

  return (
    <>
      <span className="dbv-transfer">
        <button onClick={exportDb} disabled={exporting} title="Baixar uma cópia do banco inteiro (.db)">{exporting ? 'Exportando…' : '⬇ Exportar'}</button>
        <button onClick={() => input.current.click()} title="Substituir o banco por um arquivo .db">⬆ Importar</button>
        <input ref={input} type="file" accept=".db,.sqlite,.sqlite3" hidden onChange={pick} />
      </span>
      {dlg && (
        <div className="modal-bg dbv-modal" onKeyDown={e => e.stopPropagation()}>
          <div className="modal proj-modal" role="alertdialog" aria-modal="true" aria-label="Importar banco">
            {dlg.done ? (
              <>
                <h3>Banco importado</h3>
                <p>Antes de substituir, o banco anterior foi salvo no servidor, na pasta do banco, como <b>{dlg.done.backup}</b>.</p>
                <p>Todas as sessões foram encerradas. Entre com uma conta do arquivo importado. Master: <b>{dlg.done.masters.join(', ')}</b></p>
                <div className="modal-actions"><button autoFocus className="primary" onClick={() => { window.location.href = '/login'; }}>Ir para o login</button></div>
              </>
            ) : (
              <>
                <h3>Substituir o banco de dados?</h3>
                <p>Arquivo: <b>{dlg.file.name}</b> ({size(dlg.file.size)})</p>
                <p className="warn"><b>Todos os dados atuais serão substituídos</b> pelos do arquivo: usuários, projetos, mapas e conteúdos. Uma cópia do banco atual é salva antes, e todos precisarão entrar de novo.</p>
                <p>Os arquivos anexados aos blocos (pasta <code>uploads</code>) não fazem parte do banco e não são importados.</p>
                {dlg.err && <p className="warn" role="alert">{dlg.err}</p>}
                <div className="modal-actions">
                  <button autoFocus disabled={dlg.busy} onClick={() => setDlg(null)}>Cancelar</button>
                  <button className="danger" disabled={dlg.busy} onClick={importDb}>{dlg.busy ? 'Importando…' : 'Substituir banco'}</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}

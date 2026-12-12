// Copiar para a área de transferência (só no navegador). Devolvem true se copiou.
export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch {  // contexto sem permissão de clipboard
    const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch {}
    ta.remove(); return ok;
  }
}
// texto que ainda vai chegar: a cópia é pedida já no clique, porque alguns navegadores a recusam segundos depois
export async function copyLater(promise) {
  const blob = promise.then(t => new Blob([t], { type: 'text/plain' })); blob.catch(() => {});
  try { await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })]); return true; }
  catch { return copyText(await promise); }
}

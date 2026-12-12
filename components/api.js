// chamada à API: corpo em JSON ou FormData; devolve o JSON ou lança a mensagem de erro do servidor. Usada pelo Roadmap e pelo Kanban.
export async function call(url, method = 'GET', body, extra) {
  const json = body !== undefined && !(body instanceof FormData);
  let r;
  try { r = await fetch(url, { method, body: json ? JSON.stringify(body) : body, headers: json ? { 'Content-Type': 'application/json' } : undefined, ...extra }); }
  catch { throw new Error('Sem conexão com o servidor.'); }
  if (r.status === 401) { window.location.href = `/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`; throw new Error('sessão expirada'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || (r.status === 413 ? 'Os arquivos são grandes demais para o servidor.' : `erro ${r.status}`));
  return d;
}

// O lado do visitante: /landingpage/<slug> e, no domínio próprio da página, "/" (o proxy.js reescreve para /landingpage/~<domínio>).
import { AuthError, clientIp, getCookie, rateLimit, userFromRequest } from './auth.js';
import { arquivoPublico, cookieDe, paginaDoEndereco, secoesDe, senhaCerta } from './landing.js';
import { capaPublica } from './landing-produtos.js';
import { MAX_ENVIO, receber } from './landing-contatos.js';
import { naoEncontrada, renderPagina, telaSenha } from './landing-render.js';
import { serveFile } from './serve-file.js';

// quem está pedindo pode ver? { p, base, aberta } · rascunho só o dono vê; privada, o dono e quem tem o cookie da senha
async function abrir(req, params) {
  let chave = (await params).slug; try { chave = decodeURIComponent(chave); } catch {}
  const p = paginaDoEndereco(chave.toLowerCase()); if (!p) return null;
  const dono = userFromRequest(req)?.id === p.user_id;
  if (p.situacao === 'rascunho' && !dono) return null;
  const [nome, valor] = cookieDe(p);
  return { p, base: chave.startsWith('~') ? '' : `/landingpage/${p.slug}`, aberta: p.situacao !== 'privada' || dono || getCookie(req.headers.get('cookie'), nome) === valor };
}
const mostrar = (req, x, extra) => renderPagina(req, x.p, { base: x.base, arquivo: id => `${x.base}/arquivo/${id}`, capa: p => `${x.base}/produto/${p.id}?v=${p.headline.id}`, ...extra });
const voltar = (para, headers) => new Response(null, { status: 303, headers: { Location: para || '/', 'Cache-Control': 'no-store', ...headers } });
// corpo de formulário comum, com limite de tamanho conferido também no que chegou de verdade
async function formulario(req) {
  if (Number(req.headers.get('content-length') || 0) > MAX_ENVIO) throw new AuthError(413, 'O envio é grande demais.');
  if (!/^application\/x-www-form-urlencoded/i.test(req.headers.get('content-type') || '')) throw new AuthError(400, 'Envio inválido.');
  const t = await req.text(); if (t.length > MAX_ENVIO) throw new AuthError(413, 'O envio é grande demais.');
  return new URLSearchParams(t);
}

export async function pagina(req, { params }) {
  const x = await abrir(req, params); if (!x) return naoEncontrada(req);
  if (!x.aberta) return telaSenha(req, x.base);
  return mostrar(req, x, new URL(req.url).searchParams.get('enviado') === '1' ? { aviso: { t: 'Recebemos os seus dados. Obrigado!' } } : {});
}
export async function senha(req, { params }) {
  const x = await abrir(req, params); if (!x) return naoEncontrada(req);
  if (x.p.situacao !== 'privada') return voltar(x.base);
  try {
    rateLimit(`lp:senha:${x.p.id}:${clientIp(req)}`, 10, 600); rateLimit(`lp:senha:${x.p.id}`, 200, 3600);
    if (!senhaCerta(x.p, (await formulario(req)).get('senha'))) return telaSenha(req, x.base, 'Senha incorreta.', 401);
  } catch (e) { if (e instanceof AuthError) return telaSenha(req, x.base, e.message, e.status); throw e; }
  const [nome, valor] = cookieDe(x.p), https = (req.headers.get('x-forwarded-proto') || new URL(req.url).protocol.replace(':', '')) === 'https';
  return voltar(x.base, { 'Set-Cookie': `${nome}=${valor}; Path=${x.base || '/'}; HttpOnly; SameSite=Lax; Max-Age=${7 * 86400}${https ? '; Secure' : ''}` });
}
export async function contato(req, { params }) {
  const x = await abrir(req, params); if (!x) return naoEncontrada(req);
  if (!x.aberta) return telaSenha(req, x.base, undefined, 401);
  try { receber(x.p, await formulario(req), clientIp(req)); }
  catch (e) { if (e instanceof AuthError) return mostrar(req, x, { aviso: { t: `${e.message} Os seus dados não foram enviados.`, erro: true }, status: e.status }); throw e; }
  return voltar(`${x.base || '/'}?enviado=1`);
}
// a capa de um produto do catálogo que está na página
export async function capaProduto(req, ctx) {
  const x = await abrir(req, ctx.params), f = x?.aberta && capaPublica(x.p, secoesDe(x.p.id), (await ctx.params).id);
  return f ? serveFile(req, f) : new Response(null, { status: 404 });
}
export async function arquivo(req, ctx) {
  const x = await abrir(req, ctx.params), f = x?.aberta && arquivoPublico(x.p, (await ctx.params).id);
  return f ? serveFile(req, f) : new Response(null, { status: 404 });
}

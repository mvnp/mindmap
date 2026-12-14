import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { NextResponse } from 'next/server';
import { desvioDoApp, ehApp } from './lib/app.js';

// Primeira barreira: tudo exige sessão, exceto a landing page (/ e /landingpage), login, cadastro, recuperação/redefinição de senha e verificação.
// (A validação real da sessão é feita no banco, nas rotas de API e na página inicial.)
const PUBLIC_PAGES = ['/', '/landingpage', '/login', '/cadastro', '/recuperar-senha', '/redefinir-senha', '/verificar', '/convite'];
// /api/invites: convite por token (o aceite exige login na própria rota). /p/<uuid> exige login (cadastro na ferramenta)
const PUBLIC_PREFIXES = ['/api/invites/', '/landingpage/'];
// domínio próprio de uma landing page: só os que estão cadastrados numa delas. Qualquer outro host segue como sempre, então um APP_URL errado não tira o site do ar
function dominioProprio(req) {
  const h = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '').toLowerCase().replace(/:\d+$/, '').replace(/^www\./, '');
  let sistema; try { sistema = new URL(process.env.APP_URL).hostname.toLowerCase().replace(/^www\./, ''); } catch {}
  if (h === sistema || !/[a-z]/.test(h) || !h.includes('.')) return null;   // o próprio sistema, IP ou localhost: nem consulta
  try {
    const db = (globalThis.__lpdb ??= new DatabaseSync(process.env.MINDMAP_DB || path.join(process.cwd(), 'mindmap.db'), { readOnly: true }));
    return db.prepare('SELECT 1 FROM landing_paginas WHERE dominio = ?').get(h) ? h : null;
  } catch { return null; }
}
const PUBLIC_API = ['/api/auth/login', '/api/auth/register', '/api/auth/forgot', '/api/auth/reset', '/api/auth/verify', '/api/auth/resend', '/api/auth/logout'];

export function proxy(req) {
  const { pathname } = req.nextUrl;
  const isApi = pathname.startsWith('/api/');

  // num domínio próprio só existe a landing page cadastrada nele: nem login, nem API, nem as páginas dos outros
  const dominio = dominioProprio(req);
  if (dominio) {
    const url = req.nextUrl.clone();
    url.pathname = /^\/$|^\/(?:contato|senha)$|^\/(?:arquivo|produto)\/\d+$/.test(pathname) ? `/landingpage/~${dominio}${pathname === '/' ? '' : pathname}` : '/landingpage/~';
    return NextResponse.rewrite(url);
  }

  // proteção CSRF: requisições que alteram dados só valem do mesmo site
  if (isApi && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    const origin = req.headers.get('origin');
    const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
    if (origin) {
      let ok = false;
      try { ok = new URL(origin).host === host; } catch {}
      if (!ok) return NextResponse.json({ error: 'origem não permitida' }, { status: 403 });
    }
  }

  // no aplicativo só existe a Academy
  const desvio = !isApi && ehApp(req.headers) && desvioDoApp(pathname);
  if (desvio) { const url = req.nextUrl.clone(); url.pathname = desvio; url.search = ''; return NextResponse.redirect(url); }

  if (PUBLIC_PAGES.includes(pathname) || PUBLIC_API.includes(pathname) || PUBLIC_PREFIXES.some(p => pathname.startsWith(p))) return NextResponse.next();

  if (!req.cookies.get('mm_session')?.value) {
    if (isApi) return NextResponse.json({ error: 'não autenticado' }, { status: 401 });
    const url = req.nextUrl.clone();
    const dest = pathname + req.nextUrl.search;
    url.pathname = '/login'; url.search = '';
    if (pathname !== '/') url.searchParams.set('next', dest);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.svg).*)'] };

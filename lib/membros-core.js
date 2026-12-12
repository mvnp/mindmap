// Área de membros: regras sem banco, usadas no servidor e no navegador.

// do mais alto ao mais baixo; cada nível mora dentro do anterior
export const NIVEIS = {
  projeto: { nome: 'projeto', filho: 'curso' },
  curso: { nome: 'curso ou mentoria', pai: 'projeto', filho: 'categoria' },
  categoria: { nome: 'categoria', pai: 'curso', filho: 'modulo' },
  modulo: { nome: 'módulo', pai: 'categoria', filho: 'aula' },
  aula: { nome: 'aula', pai: 'modulo' },
};
export const TIPOS_CURSO = { curso: 'Curso', mentoria: 'Mentoria' };
export const NIVEIS_CURSO = ['Iniciante', 'Intermediário', 'Avançado'];
export const FORMATOS = ['3:4', '9:16'];   // capas em pé, sempre em um destes dois
export const MINIMO = 0.8;                 // parte do vídeo que precisa ser assistida
export const DIAS_NOVO = 30;
export const MAX = { titulo: 160, resumo: 600, descricao: 4000, comentario: 4000, hashtags: 12, hashtag: 40, instrutor: 120, link: 500 };

// campos que a IA preenche em cada nível, com os nomes que ela usa, e os que têm outro nome no banco
const COMUNS = ['titulo', 'resumo', 'descricao', 'endereco'];
const DO_NIVEL = {
  projeto: ['suporte'], curso: ['tipo', 'formato', 'instrutor', 'nivel_curso', 'link_compra'], categoria: ['formato', 'ativo'],
  modulo: ['ativo', 'conteudo', 'hashtags'], aula: ['conteudo', 'hashtags', 'video_url', 'duracao'],
};
export const camposDoNivel = nivel => [...COMUNS, ...DO_NIVEL[nivel]];
export const NO_BANCO = { endereco: 'slug', nivel_curso: 'nivel' };

/* ---------- endereço amigável ---------- */
export const slugDe = t => String(t ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '');

/* ---------- hashtags: "#React, hooks" → ['React', 'hooks'] ---------- */
export function hashtagsDe(v) {
  const out = [];
  for (const t of (Array.isArray(v) ? v : String(v ?? '').split(/[,;\s#]+/)).map(x => String(x).replace(/[#,;\s]+/g, '').slice(0, MAX.hashtag))) {
    if (t && out.length < MAX.hashtags && !out.some(x => x.toLowerCase() === t.toLowerCase())) out.push(t);
  }
  return out;
}

/* ---------- vídeo ---------- */
export const PROVEDORES = { youtube: 'YouTube', vimeo: 'Vimeo', panda: 'Panda Video', bunny: 'Bunny' };
export const PROVEDORES_ATIVOS = ['youtube'];   // os demais entram com um adaptador em components/membros/video.js
// link colado → { provedor, id } ou null
export function lerVideo(link) {
  let u; try { u = new URL(/^https?:\/\//i.test(String(link).trim()) ? String(link).trim() : `https://${String(link).trim()}`); } catch { return null; }
  const h = u.hostname.toLowerCase().replace(/^(www|m|music)\./, ''), p = u.pathname.split('/').filter(Boolean);
  const yt = id => (/^[\w-]{11}$/.test(id || '') ? { provedor: 'youtube', id } : null);
  if (h === 'youtu.be') return yt(p[0]);
  if (h === 'youtube.com' || h === 'youtube-nocookie.com') return yt(['embed', 'shorts', 'live', 'v'].includes(p[0]) ? p[1] : u.searchParams.get('v'));
  if (h === 'vimeo.com' || h === 'player.vimeo.com') { const id = p.find(x => /^\d+$/.test(x)); return id ? { provedor: 'vimeo', id } : null; }
  if (/(^|\.)pandavideo\.com(\.br)?$/.test(h)) { const id = u.searchParams.get('v') || p.at(-1); return id ? { provedor: 'panda', id } : null; }
  if (/(^|\.)mediadelivery\.net$/.test(h)) return p.length > 2 ? { provedor: 'bunny', id: p.slice(1, 3).join('/') } : null;
  return null;
}

/* ---------- tempo ---------- */
export const relogio = s => { const t = Math.max(0, Math.floor(s || 0)), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, z = n => String(n).padStart(2, '0'); return h ? `${h}:${z(m)}:${z(t % 60)}` : `${m}:${z(t % 60)}`; };
// "1:02:03", "12:30" ou "12" (minutos) → segundos; null = não entendi
export function segundosDe(v) {
  const p = String(v ?? '').trim().split(':'); if (!p[0] || p.length > 3 || p.some(x => !/^\d{1,4}$/.test(x))) return null;
  const n = p.map(Number); return n.length === 1 ? n[0] * 60 : n.reduce((a, b) => a * 60 + b, 0);
}
export const duracaoCurta = s => { const m = Math.max(s > 0 ? 1 : 0, Math.round((s || 0) / 60)), h = Math.floor(m / 60); return h ? `${h}h${m % 60 ? ` ${m % 60}min` : ''}` : `${m}min`; };

/* ---------- trechos assistidos: [[início, fim], …] em segundos, em ordem e sem sobreposição ---------- */
export function unir(trechos, novo) {
  const out = [];
  for (const [a, b] of [...trechos, novo].filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0])) {
    const u = out.at(-1);
    if (u && a <= u[1] + 0.5) u[1] = Math.max(u[1], b);   // meio segundo de folga: o relógio do player não é exato
    else out.push([a, b]);
  }
  return out;
}
export const somar = trechos => trechos.reduce((s, [a, b]) => s + b - a, 0);

/* ---------- endereço → item. partes: ['projeto', 'curso', …] já decodificadas ---------- */
// para no que existir: um endereço antigo ou bloqueado ainda mostra a tela mais próxima
export function achar(arvore, partes) {
  const r = {}, passos = [['projeto', 'cursos'], ['curso', 'categorias'], ['categoria', 'modulos'], ['modulo', 'aulas'], ['aula', null]];
  let lista = arvore;
  for (let i = 0; i < partes.length; i++) {
    const [nivel, filhos] = passos[i] || [], x = lista?.find(y => y.slug === partes[i]);
    if (!nivel || !x) break;
    r[nivel] = x; lista = filhos ? x[filhos] : null;
  }
  return r;
}
export const partesDe = pathname => pathname.split('/').slice(2).filter(Boolean).map(p => { try { return decodeURIComponent(p); } catch { return p; } });

/* ---------- progresso de uma lista de aulas ---------- */
export function andamento(aulas) {
  const feitas = aulas.filter(a => a.concluida).length;
  return { feitas, total: aulas.length, pct: aulas.length ? Math.round(aulas.reduce((s, a) => s + (a.concluida ? 1 : Math.min(a.parte, 0.99)), 0) / aulas.length * 100) : 0, visto: aulas.map(a => a.visto).filter(Boolean).sort().at(-1) ?? null };
}
// de onde continuar: a última aula aberta e não concluída; senão a primeira que falta; senão a primeira
export const retomar = aulas => aulas.filter(a => a.visto && !a.concluida).sort((a, b) => b.visto.localeCompare(a.visto))[0] || aulas.find(a => !a.concluida) || aulas[0] || null;

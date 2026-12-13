// Academy: regras sem banco, usadas no servidor e no navegador.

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
// imagens de cada nível e do produto. A proporção da capa vem do formato do item; as outras: [nome, proporção, tamanho ideal, para que serve]
export const PAPEIS = { projeto: [], curso: ['capa', 'headline', 'feed', 'story'], categoria: ['capa'], modulo: ['capa', 'headline'], aula: [], produto: ['headline', 'feed', 'story'], area: ['headline'] };
export const IMAGENS = {
  headline: ['Capa da headline', '16:9', '1920 × 1080', 'Deitada, para o banner'],
  feed: ['Instagram: feed', '4:5', '1080 × 1350', 'Em pé, para o post'],
  story: ['Instagram: story', '9:16', '1080 × 1920', 'Tela cheia, para o story'],
};
export const FORMATOS = ['3:4', '9:16'];   // capas em pé, sempre em um destes dois
export const MINIMO = 0.8;                 // parte do vídeo que precisa ser assistida
export const DIAS_NOVO = 30;
export const MAX = { titulo: 160, categoria: 60, resumo: 600, descricao: 4000, comentario: 4000, hashtags: 12, hashtag: 40, instrutor: 120, link: 500, condicao: 120, selo: 24, caracteristicas: 30, caracteristica: 80, caracteristica_valor: 200 };

// campos que a IA preenche em cada nível, com os nomes que ela usa, e os que têm outro nome no banco
const COMUNS = ['titulo', 'resumo', 'descricao', 'endereco'];
const DO_NIVEL = {
  projeto: ['suporte'], curso: ['tipo', 'formato', 'instrutor', 'nivel_curso', 'hashtags'], categoria: ['formato', 'ativo'],
  modulo: ['ativo', 'conteudo', 'hashtags'], aula: ['conteudo', 'hashtags', 'video_url', 'duracao'],
};
// o produto não é um nível: não mora dentro de nada, só aponta para os cursos que libera
export const CAMPOS_PRODUTO = ['titulo', 'resumo', 'descricao', 'hashtags', 'cursos', 'preco', 'desconto_tipo', 'desconto', 'oferta_fim', 'condicao', 'checkout', 'landing', 'acesso_dias', 'garantia_dias', 'selo', 'caracteristicas', 'ativo'];
export const camposDoNivel = nivel => (nivel === 'produto' ? CAMPOS_PRODUTO : [...COMUNS, ...DO_NIVEL[nivel]]);
export const nomeDe = nivel => (nivel === 'produto' ? 'produto' : NIVEIS[nivel]?.nome || nivel);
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

/* ---------- dinheiro e datas. Valores em centavos; dias e horas sempre no horário de Brasília ---------- */
export const reais = c => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
// "1.297,50", "R$ 497" ou 497.9 → centavos; vazio = 0; null = não entendi
export function centavosDe(v) {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? Math.round(v * 100) : null;
  let t = String(v ?? '').replace(/R\$|\s/g, ''); if (!t) return 0;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  return /^\d+(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : null;
}
const paraCampo = c => (c ? (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, useGrouping: false }) : '');
export const hoje = (dias = 0) => new Date(Date.now() - 3 * 36e5 + dias * 864e5).toISOString().slice(0, 10);
export const agoraBR = () => new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 16);   // AAAA-MM-DDTHH:MM
export const diaBR = d => d.slice(0, 10).split('-').reverse().join('/');
export const acessoTexto = d => (!d ? 'Acesso vitalício' : `Acesso por ${d % 365 === 0 ? (d === 365 ? '1 ano' : `${d / 365} anos`) : d % 30 === 0 ? (d === 30 ? '1 mês' : `${d / 30} meses`) : d === 1 ? '1 dia' : `${d} dias`}`);
// quanto o produto custa agora. Vencida a oferta, volta ao preço cheio
export function precoDe(p, agora = Date.now()) {
  const fim = p.oferta_fim ? Date.parse(`${p.oferta_fim}:00-03:00`) : null, vale = p.desconto > 0 && (!fim || agora < fim);
  const menos = !vale ? 0 : p.desconto_tipo === 'percentual' ? Math.round(p.preco * p.desconto / 100) : p.desconto;
  return { cheio: p.preco, final: p.preco - menos, vale, venceu: p.desconto > 0 && !vale, fim: vale ? fim : null, pct: p.preco ? Math.round(menos / p.preco * 100) : 0 };
}
// o que se vende: 'membros' é a Academy; o resto, acesso a uma ferramenta
export const tipoDe = sistema => (sistema === 'membros' ? 'curso' : 'software');
export const TIPOS_PRODUTO = { curso: 'Curso', software: 'Software' };
// produto do banco → campos do formulário
export const produtoNoForm = p => ({
  caracteristicas: p.caracteristicas,
  titulo: p.titulo, resumo: p.resumo, descricao: p.descricao, hashtags: p.hashtags, cursos: p.cursos, preco: paraCampo(p.preco), desconto_tipo: p.desconto_tipo, desconto: p.desconto_tipo === 'valor' ? paraCampo(p.desconto) : String(p.desconto || ''),
  oferta_fim: p.oferta_fim, condicao: p.condicao, checkout: p.checkout, landing: p.landing, acesso_dias: p.acesso_dias, garantia_dias: p.garantia_dias || '', selo: p.selo, ativo: p.ativo ? 1 : 0,
});

/* ---------- vídeo ---------- */
export const PROVEDORES = { youtube: 'YouTube', vimeo: 'Vimeo', panda: 'Panda Video', bunny: 'Bunny' };
export const PROVEDORES_ATIVOS = ['youtube', 'bunny'];   // os demais entram com um adaptador em components/membros/video.js
// arquivos que a Bunny converte, do mais comum ao mais raro, e o maior tamanho
export const EXT_VIDEO = ['mp4', 'mov', 'mkv', 'webm', 'avi', 'm4v', 'wmv', 'flv', 'mpeg', 'ts'], MAX_VIDEO = 230e9;
// link colado → { provedor, id } ou null
export function lerVideo(link) {
  let u; try { u = new URL(/^https?:\/\//i.test(String(link).trim()) ? String(link).trim() : `https://${String(link).trim()}`); } catch { return null; }
  const h = u.hostname.toLowerCase().replace(/^(www|m|music)\./, ''), p = u.pathname.split('/').filter(Boolean);
  const yt = id => (/^[\w-]{11}$/.test(id || '') ? { provedor: 'youtube', id } : null);
  if (h === 'youtu.be') return yt(p[0]);
  if (h === 'youtube.com' || h === 'youtube-nocookie.com') return yt(['embed', 'shorts', 'live', 'v'].includes(p[0]) ? p[1] : u.searchParams.get('v'));
  if (h === 'vimeo.com' || h === 'player.vimeo.com') { const id = p.find(x => /^\d+$/.test(x)); return id ? { provedor: 'vimeo', id } : null; }
  if (/(^|\.)pandavideo\.com(\.br)?$/.test(h)) { const id = u.searchParams.get('v') || p.at(-1); return id ? { provedor: 'panda', id } : null; }
  if (/(^|\.)mediadelivery\.net$/.test(h)) return /^\d+$/.test(p[1]) && /^[0-9a-f-]{36}$/.test(p[2]) ? { provedor: 'bunny', id: `${p[1]}/${p[2]}` } : null;
  return null;
}

/* ---------- qual vídeo é de qual aula, pelo nome do arquivo ---------- */
const semNumero = s => s.replace(/^(?:(?:aula|modulo|mod|video|a|m)?-?\d+-)+(?=.*[a-z])/, '');
const palavras = s => new Set(s.split('-').filter(p => p.length > 2 || /^\d+$/.test(p)));
function semelhanca(video, aula) {
  const v = slugDe(video), a = slugDe(aula); if (!v || !a) return 0;
  if (v === a) return 1;
  const x = semNumero(v), y = semNumero(a); if (x === y && /[a-z]/.test(x) && !/^(aula|video|modulo)(-\d+)*$/.test(x)) return 0.95;
  const p = palavras(x), q = palavras(y), iguais = [...p].filter(t => q.has(t)).length, r = iguais / Math.max(1, new Set([...p, ...q]).size);
  return r >= 0.6 ? r * 0.9 : 0;
}
// "Módulo 2 - Aula 3", "M2A3" ou só "03" → a aula daquela posição. Só o número, sem o módulo, vale quando o curso tem um módulo só
function naPosicao(nome, modulos) {
  const s = slugDe(nome), par = s.match(/(?:^|-)m(?:od(?:ulo)?)?-?0*(\d+)-?a(?:ula)?-?0*(\d+)(?:-|$)/), so = s.match(/^(?:aula-?|video-?)?0*(\d+)(?:-|$)/);
  return par ? modulos[par[1] - 1]?.[par[2] - 1] : so && modulos.length === 1 ? modulos[0][so[1] - 1] : undefined;
}
// troca de vídeo: com a duração praticamente igual, o progresso dos alunos continua valendo
export const mesmaDuracao = (antes, depois) => antes > 0 && depois > 0 && Math.abs(antes - depois) <= Math.max(5, antes * 0.02);
// videos: [{ id, titulo, arquivo }] · modulos: [[{ id, titulo }, …], …] na ordem do curso · livres: ids das aulas que podem receber. → { aula: vídeo }, cada vídeo uma vez
export function sugerirPares(videos, modulos, livres) {
  const pares = {}, usados = new Set(), l = [], pode = new Set(livres), semExt = n => String(n).replace(/\.[^.]+$/, '');
  for (const v of videos) for (const a of modulos.flat()) if (pode.has(a.id)) { const n = Math.max(semelhanca(v.titulo, a.titulo), semelhanca(semExt(v.arquivo), a.titulo)); if (n) l.push([n, v.id, a.id]); }
  const casar = (v, a) => { if (!usados.has(v) && !(a in pares)) { pares[a] = v; usados.add(v); } };
  for (const [, v, a] of l.sort((x, y) => y[0] - x[0])) casar(v, a);
  for (const v of videos) { const a = naPosicao(semExt(v.arquivo), modulos) || naPosicao(v.titulo, modulos); if (a && pode.has(a.id)) casar(v.id, a.id); }
  return pares;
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
// de quem é a página: a Academy do endereço, a do projeto aberto ou, no modo Editar e para o master, a própria. null = aluno de várias Academies, vendo todas juntas
export function areaDaRota(partes, areas, projetos, propria) {
  const achada = partes[0] === 'area' ? areas.find(a => a.slug === partes[1]) : Object.hasOwn(projetos, partes[0] ?? '') ? areas.find(a => a.id === projetos[partes[0]]) : null;
  return achada || (propria && (areas.find(a => a.minha) || areas.find(a => a.gere))) || (areas.length === 1 ? areas[0] : null);
}
export const partesDe = pathname => pathname.split('/').slice(2).filter(Boolean).map(p => { try { return decodeURIComponent(p); } catch { return p; } });

/* ---------- progresso de uma lista de aulas ---------- */
export function andamento(aulas) {
  const feitas = aulas.filter(a => a.concluida).length;
  return { feitas, total: aulas.length, pct: aulas.length ? Math.round(aulas.reduce((s, a) => s + (a.concluida ? 1 : Math.min(a.parte, 0.99)), 0) / aulas.length * 100) : 0, visto: aulas.map(a => a.visto).filter(Boolean).sort().at(-1) ?? null };
}
// de onde continuar: a última aula aberta e não concluída; senão a primeira que falta; senão a primeira
export const retomar = aulas => aulas.filter(a => a.visto && !a.concluida).sort((a, b) => b.visto.localeCompare(a.visto))[0] || aulas.find(a => !a.concluida) || aulas[0] || null;

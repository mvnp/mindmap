// Área de membros: projeto → curso ou mentoria → categoria → módulo → aula. O conteúdo é do sistema (qualquer master edita);
// o aluno só abre os cursos em que está matriculado, e os demais aparecem para ele como vitrine.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { db, tx } from './db.js';
import { AuthError } from './auth.js';
import { LIMITS, absPath, classify, extOf, rm, safeName } from './conteudo.js';
import { DIAS_NOVO, FORMATOS, MAX, NIVEIS, NIVEIS_CURSO, PROVEDORES, PROVEDORES_ATIVOS, TIPOS_CURSO, hashtagsDe, lerVideo, slugDe } from './membros-core.js';

const COMUNS = `titulo TEXT NOT NULL,
  slug TEXT NOT NULL,                           -- endereço amigável, único entre irmãos
  resumo TEXT NOT NULL DEFAULT '',
  descricao TEXT NOT NULL DEFAULT '',
  ordem INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP`;
db.exec(`
CREATE TABLE IF NOT EXISTS membros_projetos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ${COMUNS},
  suporte TEXT NOT NULL DEFAULT '',             -- link do balão de suporte (WhatsApp, e-mail, página)
  UNIQUE (slug)
);
CREATE TABLE IF NOT EXISTS membros_cursos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pai_id INTEGER NOT NULL REFERENCES membros_projetos(id) ON DELETE CASCADE,
  ${COMUNS},
  tipo TEXT NOT NULL DEFAULT 'curso' CHECK (tipo IN ('curso', 'mentoria')),
  formato TEXT NOT NULL DEFAULT '3:4' CHECK (formato IN ('3:4', '9:16')),   -- proporção da capa
  instrutor TEXT NOT NULL DEFAULT '',
  nivel TEXT NOT NULL DEFAULT '',
  link_compra TEXT NOT NULL DEFAULT '',         -- botão de quem ainda não tem acesso
  UNIQUE (pai_id, slug)
);
CREATE TABLE IF NOT EXISTS membros_categorias (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pai_id INTEGER NOT NULL REFERENCES membros_cursos(id) ON DELETE CASCADE,
  ${COMUNS},
  formato TEXT NOT NULL DEFAULT '3:4' CHECK (formato IN ('3:4', '9:16')),   -- vale para a capa dela e dos módulos
  ativo INTEGER NOT NULL DEFAULT 1,             -- 0 = cinza, com cadeado; bloqueia também os módulos
  UNIQUE (pai_id, slug)
);
CREATE TABLE IF NOT EXISTS membros_modulos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pai_id INTEGER NOT NULL REFERENCES membros_categorias(id) ON DELETE CASCADE,
  ${COMUNS},
  conteudo TEXT NOT NULL DEFAULT '',            -- HTML (higienizado no navegador ao mostrar e ao salvar)
  hashtags TEXT NOT NULL DEFAULT '',            -- separadas por vírgula
  ativo INTEGER NOT NULL DEFAULT 1,
  UNIQUE (pai_id, slug)
);
CREATE TABLE IF NOT EXISTS membros_aulas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pai_id INTEGER NOT NULL REFERENCES membros_modulos(id) ON DELETE CASCADE,
  ${COMUNS},
  conteudo TEXT NOT NULL DEFAULT '',
  hashtags TEXT NOT NULL DEFAULT '',
  video_url TEXT NOT NULL DEFAULT '',
  provedor TEXT,                                -- youtube (vimeo, panda e bunny: em breve)
  video_id TEXT,
  duracao INTEGER NOT NULL DEFAULT 0,           -- segundos; base da regra dos 80%
  UNIQUE (pai_id, slug)
);
CREATE TABLE IF NOT EXISTS membros_arquivos (   -- capas e anexos. alvo_id sem chave estrangeira: aponta para tabelas diferentes
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  alvo TEXT NOT NULL CHECK (alvo IN ('curso', 'categoria', 'modulo', 'aula', 'comentario')),
  alvo_id INTEGER NOT NULL,
  papel TEXT NOT NULL CHECK (papel IN ('capa', 'headline', 'anexo')),
  nome TEXT NOT NULL,
  caminho TEXT NOT NULL,
  mime TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('texto', 'imagem', 'pdf', 'audio', 'planilha', 'documento')),
  tamanho INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_membros_arquivos_a ON membros_arquivos(alvo, alvo_id);
CREATE TABLE IF NOT EXISTS membros_matriculas (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  curso_id INTEGER NOT NULL REFERENCES membros_cursos(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, curso_id)
);
CREATE TABLE IF NOT EXISTS membros_progresso (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  aula_id INTEGER NOT NULL REFERENCES membros_aulas(id) ON DELETE CASCADE,
  trechos TEXT NOT NULL DEFAULT '[]',           -- partes do vídeo já assistidas: [[início, fim], …] em segundos
  assistido REAL NOT NULL DEFAULT 0,            -- soma dos trechos (segundos diferentes do vídeo)
  posicao REAL NOT NULL DEFAULT 0,              -- de onde continuar
  concluida_em TEXT,
  visto_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  batida INTEGER NOT NULL DEFAULT 0,            -- último envio do player (ms): o tempo assistido não anda mais rápido que o relógio
  PRIMARY KEY (user_id, aula_id)
);
CREATE TABLE IF NOT EXISTS membros_comentarios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  aula_id INTEGER NOT NULL REFERENCES membros_aulas(id) ON DELETE CASCADE,
  pai_id INTEGER REFERENCES membros_comentarios(id) ON DELETE CASCADE,   -- resposta: só um nível
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  texto TEXT NOT NULL DEFAULT '',
  removido INTEGER NOT NULL DEFAULT 0,          -- apagado, mas com respostas de outras pessoas
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_membros_comentarios_a ON membros_comentarios(aula_id, pai_id);
CREATE TABLE IF NOT EXISTS membros_avisos (     -- até qual comentário a pessoa já viu no sino
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  visto INTEGER NOT NULL DEFAULT 0
);`);

export const TAB = { projeto: 'membros_projetos', curso: 'membros_cursos', categoria: 'membros_categorias', modulo: 'membros_modulos', aula: 'membros_aulas' };
const bad = msg => new AuthError(400, msg);
export const missing = () => new AuthError(404, 'não encontrado');
const hash = t => (t ? t.split(',') : []);
export const um = (nivel, id) => db.prepare(`SELECT * FROM ${TAB[nivel]} WHERE id = ?`).get(Number(id));
const nivelOk = n => { if (!Object.hasOwn(NIVEIS, n)) throw bad('nível inválido'); return n; };

/* ---------- acesso ---------- */
export const matriculado = (uid, cursoId) => !!db.prepare('SELECT 1 FROM membros_matriculas WHERE user_id = ? AND curso_id = ?').get(uid, cursoId);
// aula com o caminho até o projeto. Única porta para o conteúdo: sem matrícula ela nem existe; inativa, está bloqueada
export function acessoAula(user, id) {
  const a = db.prepare(`SELECT a.*, m.ativo AS m_ativo, c.ativo AS c_ativo, k.id AS curso_id, p.slug || '/' || k.slug || '/' || c.slug || '/' || m.slug || '/' || a.slug AS caminho
    FROM membros_aulas a JOIN membros_modulos m ON m.id = a.pai_id JOIN membros_categorias c ON c.id = m.pai_id JOIN membros_cursos k ON k.id = c.pai_id JOIN membros_projetos p ON p.id = k.pai_id WHERE a.id = ?`).get(Number(id));
  if (!a || (!user.master && !matriculado(user.id, a.curso_id))) throw missing();
  if (!user.master && !(a.m_ativo && a.c_ativo)) throw new AuthError(403, 'Este conteúdo está bloqueado no momento');
  return a;
}

/* ---------- arquivos ---------- */
const pasta = (alvo, id) => path.posix.join('membros', alvo, String(id));
const apagarPasta = (alvo, id) => { try { fs.rmSync(absPath(pasta(alvo, id)), { recursive: true, force: true }); } catch {} };
const arquivosDe = (alvo, id, papel = 'anexo') => db.prepare('SELECT id, nome, caminho, mime, tipo, tamanho FROM membros_arquivos WHERE alvo = ? AND alvo_id = ? AND papel = ? ORDER BY id').all(alvo, id, papel);
const semCaminho = ({ caminho, ...f }) => f;
export const anexosDe = (alvo, id) => arquivosDe(alvo, id).map(semCaminho);

const ZIP = b => b[0] === 0x50 && b[1] === 0x4b, OLE = b => b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0, OOXML = 'application/vnd.openxmlformats-officedocument.';
const OFFICE = {
  xlsx: ['planilha', `${OOXML}spreadsheetml.sheet`, ZIP], ods: ['planilha', 'application/vnd.oasis.opendocument.spreadsheet', ZIP], xls: ['planilha', 'application/vnd.ms-excel', OLE],
  docx: ['documento', `${OOXML}wordprocessingml.document`, ZIP], odt: ['documento', 'application/vnd.oasis.opendocument.text', ZIP], doc: ['documento', 'application/msword', OLE],
  rtf: ['documento', 'application/rtf', b => b.subarray(0, 5).toString('latin1') === '{\\rtf'],
};
export const ACEITA = {
  capa: [['imagem'], 'uma imagem (PNG, JPG, WebP, AVIF ou GIF)'],
  aula: [['texto', 'pdf', 'audio', 'planilha', 'documento'], 'textos, Markdown, PDFs, planilhas, documentos ou áudios'],
  comentario: [['texto', 'pdf', 'audio'], 'áudios, textos ou PDFs'],
};
// confere tudo antes de gravar qualquer coisa
export function conferir(files, regra) {
  const [tipos, rotulo] = ACEITA[regra];
  return files.map(f => {
    if (f.buf.length > LIMITS.arquivo) throw bad(`“${f.name}” passa de ${LIMITS.arquivo / 1024 / 1024} MB`);
    if (!f.buf.length) throw bad(`“${f.name}” está vazio`);
    const o = OFFICE[extOf(f.name)]; let c;
    if (o) { if (!o[2](f.buf)) throw bad(`“${f.name}” não é um arquivo ${extOf(f.name).toUpperCase()} válido`); c = { tipo: o[0], mime: o[1] }; }
    else c = classify(f.name, f.buf);
    if (!tipos.includes(c.tipo)) throw bad(`“${f.name}” não é aceito aqui: envie ${rotulo}`);
    return { ...f, ...c };
  });
}
// tudo ou nada: se algo falhar, o que já foi para o disco sai junto com a transação. fn recebe gravar(alvo, id, papel, arquivos); cada um traz o conteúdo (buf) ou o arquivo do disco a copiar (de)
export function comArquivos(fn) {
  const escritos = [];
  const gravar = (alvo, id, papel, files) => {
    for (const f of files) {
      const ext = extOf(f.name), rel = path.posix.join(pasta(alvo, id), crypto.randomBytes(12).toString('hex') + (ext ? `.${ext}` : ''));
      fs.mkdirSync(path.dirname(absPath(rel)), { recursive: true });
      escritos.push(rel); if (f.de) fs.copyFileSync(absPath(f.de), absPath(rel)); else fs.writeFileSync(absPath(rel), f.buf);
      db.prepare('INSERT INTO membros_arquivos (alvo, alvo_id, papel, nome, caminho, mime, tipo, tamanho) VALUES (?,?,?,?,?,?,?,?)').run(alvo, id, papel, safeName(f.name), rel, f.mime, f.tipo, f.de ? f.tamanho : f.buf.length);
    }
  };
  try { return tx(() => fn(gravar)); } catch (e) { escritos.forEach(rm); throw e; }
}
// linhas e pastas de vários alvos. Dentro da transação só saem as linhas; a função devolvida apaga os arquivos
export function soltarArquivos(alvo, ids) {
  for (const id of ids) db.prepare('DELETE FROM membros_arquivos WHERE alvo = ? AND alvo_id = ?').run(alvo, id);
  return () => ids.forEach(id => apagarPasta(alvo, id));
}
// arquivo que a pessoa pode abrir: capa, qualquer um com a ferramenta (a vitrine também mostra); anexo, só quem abre a aula
export function getArquivo(user, id) {
  const f = db.prepare('SELECT * FROM membros_arquivos WHERE id = ?').get(Number(id)); if (!f) throw missing();
  if (f.papel !== 'anexo') return f;
  const aula = f.alvo === 'aula' ? f.alvo_id : db.prepare('SELECT aula_id FROM membros_comentarios WHERE id = ?').get(f.alvo_id)?.aula_id;
  acessoAula(user, aula ?? 0);
  return f;
}

/* ---------- a árvore que a tela usa ---------- */
// Só títulos, capas e progresso: texto, anexos e link do vídeo vêm de getAula. bloqueado: categoria ou módulo inativo.
// liberado = false: curso da vitrine (sem matrícula), sem nada do que há dentro
export function arvore(user) {
  const todos = n => db.prepare(`SELECT * FROM ${TAB[n]} ORDER BY ordem, id`).all();
  const meus = new Set(db.prepare('SELECT curso_id FROM membros_matriculas WHERE user_id = ?').all(user.id).map(m => m.curso_id));
  const capas = new Map(db.prepare("SELECT id, alvo, alvo_id, papel FROM membros_arquivos WHERE papel != 'anexo' ORDER BY id").all().map(f => [`${f.alvo}/${f.alvo_id}/${f.papel}`, f.id]));
  const capa = (alvo, id, papel = 'capa') => capas.get(`${alvo}/${id}/${papel}`) ?? null;
  const prog = new Map(db.prepare('SELECT aula_id, assistido, concluida_em, visto_em FROM membros_progresso WHERE user_id = ?').all(user.id).map(p => [p.aula_id, p]));
  const novoDesde = new Date(Date.now() - DIAS_NOVO * 864e5).toISOString().slice(0, 19).replace('T', ' ');
  const por = n => Map.groupBy(todos(n), x => x.pai_id), cursos = por('curso'), cats = por('categoria'), mods = por('modulo'), aulas = por('aula');
  const base = x => ({ id: x.id, titulo: x.titulo, slug: x.slug, resumo: x.resumo });
  return todos('projeto').map(p => ({
    ...base(p), suporte: p.suporte, url: `/membros/${p.slug}`,
    cursos: (cursos.get(p.id) || []).map(c => {
      const liberado = user.master || meus.has(c.id), url = `/membros/${p.slug}/${c.slug}`;
      const curso = { ...base(c), url, liberado, tipo: c.tipo, formato: c.formato, capa: capa('curso', c.id), instrutor: c.instrutor, nivel: c.nivel, descricao: c.descricao, link_compra: c.link_compra, ano: Number(c.created_at.slice(0, 4)), categorias: [] };
      if (liberado) curso.categorias = (cats.get(c.id) || []).map(g => ({
        ...base(g), url: `${url}/${g.slug}`, formato: g.formato, ativo: !!g.ativo, bloqueado: !g.ativo, capa: capa('categoria', g.id), descricao: g.descricao,
        modulos: (mods.get(g.id) || []).map(m => {
          const bloqueado = !g.ativo || !m.ativo, murl = `${url}/${g.slug}/${m.slug}`, aberto = user.master || !bloqueado;
          return {
            ...base(m), url: murl, ativo: !!m.ativo, bloqueado, capa: capa('modulo', m.id), headline: capa('modulo', m.id, 'headline'), hashtags: hash(m.hashtags), novo: m.created_at > novoDesde,
            descricao: aberto ? m.descricao : '', total: (aulas.get(m.id) || []).length,
            aulas: !aberto ? [] : (aulas.get(m.id) || []).map(a => {
              const v = prog.get(a.id);
              return { id: a.id, titulo: a.titulo, slug: a.slug, url: `${murl}/${a.slug}`, duracao: a.duracao, video: !!a.video_id, concluida: !!v?.concluida_em, parte: a.duracao && v ? Math.min(1, v.assistido / a.duracao) : 0, visto: v?.visto_em ?? null };
            }),
          };
        }),
      }));
      return curso;
    }),
  }));
}

// o texto do módulo, com a mesma porta das aulas
export function getModulo(user, id) {
  const m = db.prepare('SELECT m.id, m.conteudo, m.ativo, c.ativo AS c_ativo, c.pai_id AS curso_id FROM membros_modulos m JOIN membros_categorias c ON c.id = m.pai_id WHERE m.id = ?').get(Number(id));
  if (!m || (!user.master && !matriculado(user.id, m.curso_id))) throw missing();
  if (!user.master && !(m.ativo && m.c_ativo)) throw new AuthError(403, 'Este conteúdo está bloqueado no momento');
  return { id: m.id, conteudo: m.conteudo };
}
export function getAula(user, id) {
  const a = acessoAula(user, id), p = db.prepare('SELECT * FROM membros_progresso WHERE user_id = ? AND aula_id = ?').get(user.id, a.id);
  return {
    id: a.id, titulo: a.titulo, resumo: a.resumo, descricao: a.descricao, conteudo: a.conteudo, hashtags: hash(a.hashtags), duracao: a.duracao,
    video: a.video_id ? { provedor: a.provedor, id: a.video_id } : null, arquivos: anexosDe('aula', a.id),
    progresso: { assistido: p?.assistido ?? 0, posicao: p?.posicao ?? 0, concluida: !!p?.concluida_em },
  };
}

/* ---------- edição (só o master: a rota confere) ---------- */
// tudo o que o formulário precisa
export function getItem(nivel, id) {
  const x = um(nivelOk(nivel), id); if (!x) throw missing();
  if ('hashtags' in x) x.hashtags = hash(x.hashtags);
  return { ...x, capa: arquivosDe(nivel, x.id, 'capa').map(semCaminho).at(-1) ?? null, headline: arquivosDe(nivel, x.id, 'headline').map(semCaminho).at(-1) ?? null, arquivos: anexosDe(nivel, x.id) };
}
const linha = (v, max, nome) => { const t = String(v ?? '').replace(/\s+/g, ' ').trim(); if (t.length > max) throw bad(`${nome}: o limite é de ${max} caracteres`); return t; };
const texto = (v, max, nome) => { const t = String(v ?? '').trim(); if (t.length > max) throw bad(`${nome}: o limite é de ${max} caracteres`); return t; };
const opcao = (v, lista, nome) => { if (!lista.includes(v)) throw bad(`${nome}: valor inválido`); return v; };
function link(v, nome, extras = []) {
  const t = linha(v, MAX.link, nome); if (!t) return '';
  const com = /^[a-z][a-z\d+.-]*:/i.test(t) ? t : `https://${t}`;
  try { if (['https:', 'http:', ...extras].includes(new URL(com).protocol)) return com; } catch {}
  throw bad(`${nome}: informe um endereço válido`);
}
const RESERVADOS = { projeto: ['perfil'] };   // /membros/perfil é uma página
export function slugLivre(nivel, paiId, pedido, menos = 0) {
  const raiz = slugDe(pedido) || nivel, dono = nivel === 'projeto' ? '' : 'AND pai_id = ?';
  for (let n = 1; ; n++) {
    const s = n > 1 ? `${raiz}-${n}` : raiz;
    if (!RESERVADOS[nivel]?.includes(s) && !db.prepare(`SELECT 1 FROM ${TAB[nivel]} WHERE slug = ? AND id != ? ${dono}`).get(s, menos, ...(dono ? [paiId] : []))) return s;
  }
}
// campos do nível; `antes` = item que já existe (campo não enviado fica como está)
function campos(nivel, b, antes) {
  const f = { tipo: 'curso', formato: '3:4', ativo: 1, duracao: 0, ...antes, ...b };
  const o = { titulo: linha(f.titulo, MAX.titulo, 'Título'), resumo: texto(f.resumo, MAX.resumo, 'Resumo'), descricao: texto(f.descricao, MAX.descricao, 'Descrição') };
  if (!o.titulo) throw bad('Informe o título');
  if (nivel === 'projeto') o.suporte = link(f.suporte, 'Link de suporte', ['mailto:', 'tel:']);
  if (nivel === 'curso') Object.assign(o, { tipo: opcao(f.tipo, Object.keys(TIPOS_CURSO), 'Tipo'), instrutor: linha(f.instrutor, MAX.instrutor, 'Instrutor(a)'), nivel: opcao(f.nivel || '', ['', ...NIVEIS_CURSO], 'Nível'), link_compra: link(f.link_compra, 'Link de compra') });
  if (nivel === 'curso' || nivel === 'categoria') o.formato = opcao(f.formato, FORMATOS, 'Formato da capa');
  if (nivel === 'categoria' || nivel === 'modulo') o.ativo = f.ativo ? 1 : 0;
  if (nivel === 'modulo' || nivel === 'aula') {
    o.conteudo = String(f.conteudo ?? ''); if (o.conteudo.length > LIMITS.corpo) throw bad('O conteúdo ficou grande demais');
    o.hashtags = hashtagsDe(f.hashtags ?? '').join(',');
  }
  if (nivel === 'aula') {
    o.video_url = linha(f.video_url, MAX.link, 'Link do vídeo'); o.provedor = null; o.video_id = null; o.duracao = 0;
    if (o.video_url) {
      const v = lerVideo(o.video_url);
      if (!v) throw bad('Link de vídeo não reconhecido. Cole o endereço de um vídeo do YouTube.');
      if (!PROVEDORES_ATIVOS.includes(v.provedor)) throw bad(`Vídeos do ${PROVEDORES[v.provedor]} ainda não são aceitos. Por enquanto, use o YouTube.`);
      o.provedor = v.provedor; o.video_id = v.id; o.duracao = Math.round(Number(f.duracao) || 0);
      if (!(o.duracao > 0 && o.duracao <= 86400)) throw bad('Informe a duração do vídeo: é com ela que se confere se o aluno assistiu 80%.');
    }
  }
  return o;
}
// files: cada um com `campo` = capa | headline | arquivos
function separar(nivel, files) {
  const de = c => files.filter(f => f.campo === c), capa = conferir(de('capa').slice(0, 1), 'capa'), headline = conferir(de('headline').slice(0, 1), 'capa'), anexos = conferir(de('arquivos'), 'aula');
  if ((capa.length && !['curso', 'categoria', 'modulo'].includes(nivel)) || (headline.length && nivel !== 'modulo') || (anexos.length && nivel !== 'aula')) throw bad('Este item não aceita esse arquivo');
  return { capa, headline, anexos };
}
// remover: ids de anexos · tirar: ['capa', 'headline'] · capa nova substitui a antiga. Devolve os caminhos que saem do disco depois
function trocarArquivos(nivel, id, { capa, headline, anexos }, { remover, tirar }, gravar) {
  const fora = new Set((Array.isArray(remover) ? remover : []).map(Number)), tira = Array.isArray(tirar) ? tirar : [];
  const sair = [...arquivosDe(nivel, id).filter(a => fora.has(a.id)), ...(capa.length || tira.includes('capa') ? arquivosDe(nivel, id, 'capa') : []), ...(headline.length || tira.includes('headline') ? arquivosDe(nivel, id, 'headline') : [])];
  for (const a of sair) db.prepare('DELETE FROM membros_arquivos WHERE id = ?').run(a.id);
  if (arquivosDe(nivel, id).length + anexos.length > LIMITS.arquivosPorBloco) throw bad(`No máximo ${LIMITS.arquivosPorBloco} anexos por aula`);
  gravar(nivel, id, 'capa', capa); gravar(nivel, id, 'headline', headline); gravar(nivel, id, 'anexo', anexos);
  return sair.map(a => a.caminho);
}

export function createItem(nivel, { pai, slug, remover, tirar, ...b }, files = []) {
  const n = NIVEIS[nivelOk(nivel)], paiId = n.pai ? um(n.pai, pai)?.id : null; if (n.pai && !paiId) throw bad(`Escolha onde ${nivel === 'aula' || nivel === 'categoria' ? 'a' : 'o'} ${n.nome} vai ficar`);
  const f = campos(nivel, b), arq = separar(nivel, files);
  return getItem(nivel, comArquivos(gravar => {
    f.slug = slugLivre(nivel, paiId, slug || f.titulo);
    f.ordem = db.prepare(`SELECT COALESCE(MAX(ordem), 0) + 1 AS n FROM ${TAB[nivel]} ${paiId ? 'WHERE pai_id = ?' : ''}`).get(...(paiId ? [paiId] : [])).n;
    if (paiId) f.pai_id = paiId;
    const k = Object.keys(f), id = Number(db.prepare(`INSERT INTO ${TAB[nivel]} (${k.join(', ')}) VALUES (${k.map(() => '?').join(',')})`).run(...k.map(c => f[c])).lastInsertRowid);
    trocarArquivos(nivel, id, arq, {}, gravar);
    return id;
  }));
}
// o endereço só muda quando pedem: links já enviados continuam valendo depois de trocar o título
export function updateItem(nivel, id, { pai, slug, remover, tirar, ...b }, files = []) {
  const x = um(nivelOk(nivel), id); if (!x) throw missing();
  const f = campos(nivel, b, x), arq = separar(nivel, files);
  const sair = comArquivos(gravar => {
    if (slug !== undefined && slugDe(slug) !== x.slug) f.slug = slugLivre(nivel, x.pai_id, slug || f.titulo, x.id);
    const k = Object.keys(f);
    db.prepare(`UPDATE ${TAB[nivel]} SET ${k.map(c => `${c} = ?`).join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(...k.map(c => f[c]), x.id);
    // vídeo trocado: o que foi assistido era do outro
    if (nivel === 'aula' && (f.video_id !== x.video_id || f.provedor !== x.provedor)) db.prepare("UPDATE membros_progresso SET trechos = '[]', assistido = 0, posicao = 0 WHERE aula_id = ?").run(x.id);
    return trocarArquivos(nivel, x.id, arq, { remover, tirar }, gravar);
  });
  sair.forEach(rm);
  return getItem(nivel, x.id);
}
// d: -1 sobe (ou vai para a esquerda), 1 desce
export function moveItem(nivel, id, d) {
  const x = um(nivelOk(nivel), id); if (!x) throw missing();
  tx(() => {
    const ids = db.prepare(`SELECT id FROM ${TAB[nivel]} ${x.pai_id ? 'WHERE pai_id = ?' : ''} ORDER BY ordem, id`).all(...(x.pai_id ? [x.pai_id] : [])).map(r => r.id), k = ids.indexOf(x.id), j = k + (Number(d) < 0 ? -1 : 1);
    if (j < 0 || j >= ids.length) return;
    [ids[k], ids[j]] = [ids[j], ids[k]];
    const set = db.prepare(`UPDATE ${TAB[nivel]} SET ordem = ? WHERE id = ?`); ids.forEach((i, n) => set.run(n + 1, i));
  });
}
// Cópia do item com tudo o que há dentro: textos, capas, vídeos e anexos. Não leva matrículas, progresso nem comentários, que são dos alunos.
// Fica logo depois do original ou, com `pai`, no fim do outro lugar. Devolve o id da cópia
export function cloneItem(nivel, id, { pai, titulo } = {}) {
  const x = um(nivelOk(nivel), id); if (!x) throw missing();
  const n = NIVEIS[nivel], destino = !n.pai ? null : pai === undefined ? x.pai_id : um(n.pai, pai)?.id; if (n.pai && !destino) throw bad('O destino não existe');
  const nome = titulo === undefined ? `${x.titulo.slice(0, MAX.titulo - 8)} (cópia)` : linha(titulo, MAX.titulo, 'Título'); if (!nome) throw bad('Informe o título');
  return comArquivos(gravar => {
    const copiar = (nv, o, paiId, muda) => {
      const { id: de, created_at, updated_at, ...c } = { ...o, ...(paiId ? { pai_id: paiId } : {}), ...muda }, k = Object.keys(c);
      const novo = Number(db.prepare(`INSERT INTO ${TAB[nv]} (${k.join(', ')}) VALUES (${k.map(() => '?').join(',')})`).run(...k.map(y => c[y])).lastInsertRowid);
      for (const papel of ['capa', 'headline', 'anexo']) gravar(nv, novo, papel, arquivosDe(nv, de, papel).filter(a => fs.existsSync(absPath(a.caminho))).map(a => ({ ...a, name: a.nome, de: a.caminho })));
      const f = NIVEIS[nv].filho; if (f) for (const y of db.prepare(`SELECT * FROM ${TAB[f]} WHERE pai_id = ? ORDER BY ordem, id`).all(de)) copiar(f, y, novo);
      return novo;
    };
    const irmaos = db.prepare(`SELECT id FROM ${TAB[nivel]} ${destino ? 'WHERE pai_id = ?' : ''} ORDER BY ordem, id`).all(...(destino ? [destino] : [])).map(r => r.id);
    const novo = copiar(nivel, x, destino, { titulo: nome, slug: slugLivre(nivel, destino, nome) }), k = irmaos.indexOf(x.id);
    irmaos.splice(k < 0 ? irmaos.length : k + 1, 0, novo);
    const set = db.prepare(`UPDATE ${TAB[nivel]} SET ordem = ? WHERE id = ?`); irmaos.forEach((i, o) => set.run(o + 1, i));
    return novo;
  });
}
// Põe os itens, nesta ordem, no começo de `pai`; os que já estavam lá e não vieram na lista ficam depois. Vale para reordenar e para mudar de lugar
export function arrange(nivel, pai, ids) {
  const n = NIVEIS[nivelOk(nivel)], destino = n.pai ? um(n.pai, pai)?.id : null; if (n.pai && !destino) throw bad('O destino não existe');
  const quer = [...new Set(ids.map(Number))]; if (quer.some(i => !um(nivel, i))) throw bad('Um dos itens não existe');
  tx(() => {
    const la = db.prepare(`SELECT id FROM ${TAB[nivel]} ${destino ? 'WHERE pai_id = ?' : ''} ORDER BY ordem, id`).all(...(destino ? [destino] : [])).map(r => r.id);
    for (const i of quer) if (destino && !la.includes(i)) { const x = um(nivel, i); db.prepare(`UPDATE ${TAB[nivel]} SET pai_id = ?, slug = ? WHERE id = ?`).run(destino, slugLivre(nivel, destino, x.slug, i), i); }
    const set = db.prepare(`UPDATE ${TAB[nivel]} SET ordem = ? WHERE id = ?`); [...quer, ...la.filter(i => !quer.includes(i))].forEach((i, o) => set.run(o + 1, i));
  });
}
export function deleteItem(nivel, id) {
  const x = um(nivelOk(nivel), id); if (!x) throw missing();
  const ids = { [nivel]: [x.id] };
  for (let n = nivel; NIVEIS[n].filho; n = NIVEIS[n].filho) ids[NIVEIS[n].filho] = ids[n].flatMap(p => db.prepare(`SELECT id FROM ${TAB[NIVEIS[n].filho]} WHERE pai_id = ?`).all(p).map(r => r.id));
  ids.comentario = (ids.aula || []).flatMap(a => db.prepare('SELECT id FROM membros_comentarios WHERE aula_id = ?').all(a).map(r => r.id));
  const limpar = tx(() => {
    const fs_ = Object.entries(ids).filter(([alvo]) => alvo !== 'projeto').map(([alvo, l]) => soltarArquivos(alvo, l));
    db.prepare(`DELETE FROM ${TAB[nivel]} WHERE id = ?`).run(x.id);
    return fs_;
  });
  limpar.forEach(f => f());
}
// títulos do item para cima, para a IA saber onde ele está
export function trilha(nivel, paiId) {
  const out = [];
  for (let n = NIVEIS[nivel].pai, id = paiId; n && id; n = NIVEIS[n].pai) { const x = um(n, id); if (!x) break; out.unshift([n, x]); id = x.pai_id; }
  return out;
}

/* ---------- matrículas ---------- */
export const matriculasDe = uid => db.prepare('SELECT curso_id FROM membros_matriculas WHERE user_id = ? ORDER BY curso_id').all(uid).map(r => r.curso_id);
export function setMatriculas(uid, cursos) {
  if (!Array.isArray(cursos) || cursos.some(c => !um('curso', c))) throw bad('Curso inválido');
  const quer = new Set(cursos.map(Number));
  for (const c of matriculasDe(uid)) if (!quer.has(c)) db.prepare('DELETE FROM membros_matriculas WHERE user_id = ? AND curso_id = ?').run(uid, c);
  for (const c of quer) db.prepare('INSERT OR IGNORE INTO membros_matriculas (user_id, curso_id) VALUES (?,?)').run(uid, c);
}

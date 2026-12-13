// Kanban: quadros → cards em etapas fixas, com tags, vencimento, responsável, anexos e histórico.
// Cada quadro é de UM usuário e pode ser compartilhado como um mapa: visibilidade, convites por e-mail e papel leitor/editor (lib/share.js).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { db, tx, projectRole, VISIBILIDADES } from './db.js';
import { AuthError } from './auth.js';
import { ferramentasDaConta } from './acessos.js';
import { LIMITS, classify, extOf, safeName, absPath, rm } from './conteudo.js';
import { validDate } from './roadmap.js';
import { COLUNAS, PRIORIDADES, TAGS_MAX, TAG_LETRAS, TITULO_MAX, coluna } from './kanban-core.js';

db.exec(`
CREATE TABLE IF NOT EXISTS kanban_quadros (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  uuid TEXT NOT NULL UNIQUE,                    -- endereço do quadro: /kanban?q=<uuid>
  nome TEXT NOT NULL,
  descricao TEXT NOT NULL DEFAULT '',
  visibilidade TEXT NOT NULL DEFAULT 'privado', -- privado | convidados | publico (mesmas regras dos mapas)
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_kanban_quadros_u ON kanban_quadros(user_id);
CREATE TABLE IF NOT EXISTS kanban_membros (
  quadro_id INTEGER NOT NULL REFERENCES kanban_quadros(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  papel TEXT NOT NULL DEFAULT 'leitor' CHECK (papel IN ('leitor', 'editor')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (quadro_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_kanban_membros_u ON kanban_membros(user_id);
CREATE TABLE IF NOT EXISTS kanban_convites (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  quadro_id INTEGER NOT NULL REFERENCES kanban_quadros(id) ON DELETE CASCADE,
  email TEXT NOT NULL COLLATE NOCASE,
  token_hash TEXT NOT NULL UNIQUE,
  invited_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'aceito')),
  expires_at INTEGER NOT NULL,
  accepted_user_id INTEGER,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS kanban_cards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  quadro_id INTEGER NOT NULL REFERENCES kanban_quadros(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  descricao TEXT NOT NULL DEFAULT '',           -- HTML (higienizado no navegador ao mostrar e ao salvar)
  status TEXT NOT NULL DEFAULT 'backlog' CHECK (status IN ('backlog', 'fazer', 'andamento', 'teste', 'impedimentos', 'concluido')),
  prioridade TEXT NOT NULL DEFAULT 'Média' CHECK (prioridade IN ('Baixa', 'Média', 'Alta', 'Crítica')),
  data_vencimento TEXT,                         -- AAAA-MM-DD, informativa
  ordem INTEGER NOT NULL DEFAULT 0,             -- posição dentro da etapa
  responsavel_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  criado_por INTEGER REFERENCES users(id) ON DELETE SET NULL,
  criado_por_nome TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_kanban_cards_q ON kanban_cards(quadro_id, status, ordem);
CREATE TABLE IF NOT EXISTS kanban_tags (        -- até 5 por card; a cor vem do texto (lib/kanban-core.js)
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  card_id INTEGER NOT NULL REFERENCES kanban_cards(id) ON DELETE CASCADE,
  tag TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_kanban_tags_c ON kanban_tags(card_id);
CREATE TABLE IF NOT EXISTS kanban_arquivos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  card_id INTEGER NOT NULL REFERENCES kanban_cards(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  caminho TEXT NOT NULL,
  mime TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('texto', 'imagem', 'pdf', 'audio')),
  tamanho INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_kanban_arquivos_c ON kanban_arquivos(card_id);
CREATE TABLE IF NOT EXISTS kanban_historico (   -- card_id sem chave estrangeira: o registro sobrevive à exclusão do card
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  quadro_id INTEGER NOT NULL REFERENCES kanban_quadros(id) ON DELETE CASCADE,
  card_id INTEGER NOT NULL,
  card_titulo TEXT NOT NULL,
  acao TEXT NOT NULL CHECK (acao IN ('criado', 'movido', 'editado', 'excluido')),
  status_de TEXT,
  status_para TEXT,
  detalhe TEXT,
  usuario_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  usuario_nome TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_kanban_historico_c ON kanban_historico(card_id, created_at);
CREATE TABLE IF NOT EXISTS kanban_origens (     -- vínculo do card com o tópico do mapa ou o roadmap de onde ele foi enviado
  card_id INTEGER PRIMARY KEY REFERENCES kanban_cards(id) ON DELETE CASCADE,
  quadro_id INTEGER NOT NULL REFERENCES kanban_quadros(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL CHECK (tipo IN ('mapa', 'roadmap')),
  project_id INTEGER REFERENCES projects(id) ON DELETE CASCADE,
  node_id TEXT,                                 -- sem chave estrangeira: o mapa regrava os blocos, e Ctrl+Z devolve um bloco excluído com o mesmo id
  item_id INTEGER REFERENCES roadmap_itens(id) ON DELETE CASCADE,
  criado_por INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (quadro_id, project_id, node_id),      -- uma vez em cada quadro
  UNIQUE (quadro_id, item_id)
);
CREATE INDEX IF NOT EXISTS idx_kanban_origens_p ON kanban_origens(project_id);
CREATE INDEX IF NOT EXISTS idx_kanban_origens_i ON kanban_origens(item_id);`);

/* ---------- utilidades ---------- */
const bad = msg => new AuthError(400, msg);
const missing = () => new AuthError(404, 'não encontrado');
const nomeDe = u => `${u.nome} ${u.sobrenome}`.trim();
const dataBR = s => (s ? s.split('-').reverse().join('/') : 'sem');
const linha = (v, max, nome) => {   // texto de uma linha só
  const t = String(v ?? '').replace(/\s+/g, ' ').trim();
  if (t.length > max) throw bad(`${nome}: o limite é de ${max} caracteres`);
  return t;
};
// texto puro da descrição: prévia do card e busca
const ENT = { nbsp: ' ', lt: '<', gt: '>', quot: '"', '#39': "'", amp: '&' };
const semTags = html => html.replace(/<(br|\/p|\/div|\/li|\/h\d|\/blockquote|\/pre)\b[^>]*>/gi, ' ').replace(/<[^>]*>/g, '')
  .replace(/&(nbsp|lt|gt|quot|#39|amp);/g, (_, e) => ENT[e]).replace(/\s+/g, ' ').trim();

/* ---------- acesso ---------- */
// 'owner' | 'editor' | 'viewer' | null, com as mesmas regras de projectRole (lib/db.js)
function papelEm(uid, q) {
  if (q.user_id === uid) return 'owner';
  if (q.visibilidade === 'privado') return null;
  const m = db.prepare('SELECT papel FROM kanban_membros WHERE quadro_id = ? AND user_id = ?').get(q.id, uid);
  if (m) return m.papel === 'editor' ? 'editor' : 'viewer';
  return q.visibilidade === 'publico' ? 'viewer' : null;
}
// nivel: 'ver' | 'editar' | 'dono'. Quem não enxerga o quadro recebe "não encontrado": não revela que ele existe
function acesso(uid, id, nivel = 'ver') {
  const q = db.prepare('SELECT * FROM kanban_quadros WHERE id = ?').get(Number(id)), papel = q && papelEm(uid, q);
  if (!papel) throw missing();
  if (nivel === 'dono' && papel !== 'owner') throw new AuthError(403, 'Só o dono do quadro pode fazer isso');
  if (nivel === 'editar' && papel === 'viewer') throw new AuthError(403, 'Você tem acesso somente de leitura neste quadro');
  return { ...q, papel };
}
function acessoCard(uid, id, nivel) {
  const card = db.prepare('SELECT * FROM kanban_cards WHERE id = ?').get(Number(id)); if (!card) throw missing();
  return { card, quadro: acesso(uid, card.quadro_id, nivel) };
}

/* ---------- quadros ---------- */
const publico = (uid, q) => {
  const dono = q.user_id === uid ? null : db.prepare('SELECT nome, sobrenome FROM users WHERE id = ?').get(q.user_id);
  return { id: q.id, uuid: q.uuid, nome: q.nome, descricao: q.descricao, visibilidade: q.visibilidade, papel: papelEm(uid, q), dono: dono && nomeDe(dono) };
};
// os meus e os que compartilharam comigo
export const listBoards = uid => db.prepare(`SELECT * FROM kanban_quadros q WHERE q.user_id = ?
  OR (q.visibilidade != 'privado' AND EXISTS (SELECT 1 FROM kanban_membros m WHERE m.quadro_id = q.id AND m.user_id = ?))
  ORDER BY q.user_id != ?, q.id`).all(uid, uid, uid).map(q => publico(uid, q));
export function boardByUuid(uid, uuid) {
  const q = db.prepare('SELECT * FROM kanban_quadros WHERE uuid = ?').get(String(uuid));
  return q && papelEm(uid, q) ? publico(uid, q) : null;
}
const camposQuadro = b => {
  const nome = linha(b.nome, 120, 'Nome'), descricao = String(b.descricao ?? '').trim();
  if (!nome) throw bad('Informe o nome do quadro');
  if (descricao.length > 2000) throw bad('Descrição: o limite é de 2000 caracteres');
  return [nome, descricao];
};
export function createBoard(uid, b) {
  const r = db.prepare('INSERT INTO kanban_quadros (nome, descricao, user_id, uuid) VALUES (?,?,?,?)').run(...camposQuadro(b), uid, crypto.randomUUID());
  return publico(uid, acesso(uid, r.lastInsertRowid));
}
export function updateBoard(uid, id, b) {
  const q = acesso(uid, id, 'dono');
  db.prepare('UPDATE kanban_quadros SET nome = ?, descricao = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(...camposQuadro({ ...q, ...b }), q.id);
  return publico(uid, acesso(uid, q.id));
}
const pasta = cardId => path.posix.join('kanban', String(cardId));
export const removeCardFiles = cardId => { try { fs.rmSync(absPath(pasta(cardId)), { recursive: true, force: true }); } catch {} };
export function deleteBoard(uid, id) {
  const q = acesso(uid, id, 'dono'), cards = db.prepare('SELECT id FROM kanban_cards WHERE quadro_id = ?').all(q.id);
  db.prepare('DELETE FROM kanban_quadros WHERE id = ?').run(q.id);
  cards.forEach(c => removeCardFiles(c.id));
}

// quem pode ser responsável: o dono e, se o quadro está compartilhado, os convidados que aceitaram
const pessoas = q => db.prepare(`SELECT id, nome, sobrenome FROM users WHERE id = ?
  OR (? != 'privado' AND id IN (SELECT user_id FROM kanban_membros WHERE quadro_id = ?)) ORDER BY nome, sobrenome`).all(q.user_id, q.visibilidade, q.id)
  .map(u => ({ id: u.id, nome: nomeDe(u) }));

// instante ISO (o navegador sabe o fuso) → formato do SQLite, em UTC; vazio = sem limite
const instante = v => {
  if (!v) return null;
  const d = new Date(v); if (Number.isNaN(d.getTime())) throw bad('Período inválido');
  return d.toISOString().slice(0, 19).replace('T', ' ');
};
// quadro + cards do período [desde, ate): um card entra se foi criado, editado ou movido nele
export function getBoard(uid, id, { desde, ate } = {}) {
  const q = acesso(uid, id), a = instante(desde) || '0000', z = instante(ate) || '9999';
  const tags = Map.groupBy(db.prepare('SELECT t.card_id, t.tag FROM kanban_tags t JOIN kanban_cards c ON c.id = t.card_id WHERE c.quadro_id = ? ORDER BY t.id').all(q.id), t => t.card_id);
  const cards = db.prepare(`SELECT c.id, c.titulo, c.descricao, c.status, c.prioridade, c.data_vencimento, c.responsavel_id, u.nome, u.sobrenome, c.created_at,
      (SELECT COUNT(*) FROM kanban_arquivos a WHERE a.card_id = c.id) AS anexos, (SELECT o.tipo FROM kanban_origens o WHERE o.card_id = c.id) AS origem
    FROM kanban_cards c LEFT JOIN users u ON u.id = c.responsavel_id
    WHERE c.quadro_id = ? AND ((c.created_at >= ? AND c.created_at < ?) OR EXISTS (SELECT 1 FROM kanban_historico h WHERE h.card_id = c.id AND h.created_at >= ? AND h.created_at < ?))
    ORDER BY c.ordem, c.id`).all(q.id, a, z, a, z)
    .map(({ descricao, nome, sobrenome, ...c }) => ({ ...c, previa: semTags(descricao), responsavel: c.responsavel_id ? nomeDe({ nome, sobrenome }) : null, tags: (tags.get(c.id) || []).map(t => t.tag) }));
  return { quadro: publico(uid, q), pessoas: pessoas(q), cards, total: db.prepare('SELECT COUNT(*) AS n FROM kanban_cards WHERE quadro_id = ?').get(q.id).n };
}

/* ---------- cards ---------- */
const tagsDe = id => db.prepare('SELECT tag FROM kanban_tags WHERE card_id = ? ORDER BY id').all(id).map(t => t.tag);
const arquivosDe = id => db.prepare('SELECT * FROM kanban_arquivos WHERE card_id = ? ORDER BY id').all(id);
const registrar = (user, card, acao, { de = null, para = null, detalhe = null } = {}) => db.prepare(`INSERT INTO kanban_historico
  (quadro_id, card_id, card_titulo, acao, status_de, status_para, detalhe, usuario_id, usuario_nome) VALUES (?,?,?,?,?,?,?,?,?)`)
  .run(card.quadro_id, card.id, card.titulo, acao, de, para, detalhe, user.id, nomeDe(user));
const nomeUsuario = id => { const u = id && db.prepare('SELECT nome, sobrenome FROM users WHERE id = ?').get(id); return u ? nomeDe(u) : 'ninguém'; };

/* ---------- vínculo com o Mindmap e o Roadmap ---------- */
// de onde o card veio. Quem não tem acesso à origem só fica sabendo o tipo: o quadro não revela nomes de mapas e roadmaps alheios
function origemDe(uid, cardId) {
  const o = db.prepare('SELECT * FROM kanban_origens WHERE card_id = ?').get(cardId); if (!o) return null;
  if (!ferramentasDaConta(db.prepare('SELECT id, master, ferramentas FROM users WHERE id = ?').get(uid)).includes(o.tipo === 'mapa' ? 'mindmap' : 'roadmap')) return { tipo: o.tipo, semAcesso: true };
  if (o.tipo === 'mapa') {
    if (!projectRole(uid, o.project_id)) return { tipo: 'mapa', semAcesso: true };
    const p = db.prepare('SELECT name, uuid FROM projects WHERE id = ?').get(o.project_id), n = db.prepare('SELECT text FROM nodes WHERE project_id = ? AND id = ?').get(o.project_id, o.node_id);
    // nome nulo: o tópico foi excluído do mapa
    return { tipo: 'mapa', nome: n ? n.text || 'Tópico sem texto' : null, contexto: p.name, url: n ? `/p/${p.uuid}?n=${encodeURIComponent(o.node_id)}` : `/p/${p.uuid}` };
  }
  const i = db.prepare('SELECT i.titulo, p.nome, p.user_id FROM roadmap_itens i JOIN roadmap_projetos p ON p.id = i.projeto_id WHERE i.id = ?').get(o.item_id);
  return i.user_id === uid ? { tipo: 'roadmap', nome: i.titulo || 'Sem título', contexto: i.nome, url: `/roadmap?r=${o.item_id}` } : { tipo: 'roadmap', semAcesso: true };
}
// cards vinculados que a pessoa pode ver: { mapa: id } = os de um mapa · { item: id } = os de um roadmap · { } = os de todos os roadmaps dela
// quem chama confere o acesso ao mapa ou ao roadmap
export function listLinks(uid, { mapa, item }) {
  const [onde, v] = mapa ? ['o.project_id = ?', Number(mapa)] : item ? ['o.item_id = ?', Number(item)]
    : ['o.item_id IN (SELECT i.id FROM roadmap_itens i JOIN roadmap_projetos p ON p.id = i.projeto_id WHERE p.user_id = ?)', uid];
  const quadros = new Map();
  return db.prepare(`SELECT o.card_id, o.quadro_id, o.node_id, o.item_id, c.titulo, c.status FROM kanban_origens o JOIN kanban_cards c ON c.id = o.card_id WHERE ${onde} ORDER BY o.card_id`).all(v).flatMap(({ quadro_id, ...l }) => {
    if (!quadros.has(quadro_id)) { const q = db.prepare('SELECT * FROM kanban_quadros WHERE id = ?').get(quadro_id), papel = papelEm(uid, q); quadros.set(quadro_id, papel && { id: q.id, uuid: q.uuid, nome: q.nome, papel }); }
    const quadro = quadros.get(quadro_id);
    return quadro ? [{ ...l, quadro }] : [];
  });
}
// tira o vínculo; o card e a origem continuam
export function unlinkCard(user, id) {
  const { card } = acessoCard(user.id, id, 'editar');
  tx(() => { if (db.prepare('DELETE FROM kanban_origens WHERE card_id = ?').run(card.id).changes) registrar(user, card, 'editado', { detalhe: 'vínculo com a origem removido' }); });
  return getCard(user.id, card.id);
}

export function getCard(uid, id) {
  const { card } = acessoCard(uid, id);
  return {
    ...card, responsavel: card.responsavel_id ? nomeUsuario(card.responsavel_id) : null, tags: tagsDe(card.id), origem: origemDe(uid, card.id),
    arquivos: arquivosDe(card.id).map(({ id: fid, nome, mime, tipo, tamanho }) => ({ id: fid, nome, mime, tipo, tamanho })),
    historico: db.prepare('SELECT id, acao, status_de, status_para, detalhe, usuario_nome, created_at FROM kanban_historico WHERE card_id = ? ORDER BY id DESC LIMIT 100').all(card.id),
  };
}

// campos do card, com as regras do quadro; `antes` = card que já existe (campo não enviado fica como está)
function camposCard(quadro, b, antes) {
  const f = { titulo: '', descricao: '', prioridade: 'Média', data_vencimento: null, responsavel_id: null, tags: [], ...antes, ...b };
  const titulo = linha(f.titulo, TITULO_MAX, 'Título'); if (!titulo) throw bad('Informe o título do card');
  const descricao = String(f.descricao ?? ''); if (descricao.length > LIMITS.corpo) throw bad('A descrição ficou grande demais');
  if (!PRIORIDADES.some(p => p.nome === f.prioridade)) throw bad('Prioridade inválida');
  const responsavel_id = f.responsavel_id ? Number(f.responsavel_id) : null;
  // quem perdeu o acesso continua nos cards em que já estava, mas não entra em outros
  if (responsavel_id !== null && responsavel_id !== antes?.responsavel_id && !pessoas(quadro).some(p => p.id === responsavel_id)) throw bad('O responsável precisa ter acesso ao quadro');
  const tags = [];
  for (const t of Array.isArray(f.tags) ? f.tags : []) {
    const v = linha(t, TAG_LETRAS, 'Tag');
    if (v && !tags.some(x => x.toLowerCase() === v.toLowerCase())) tags.push(v);
  }
  if (tags.length > TAGS_MAX) throw bad(`Cada card aceita no máximo ${TAGS_MAX} tags`);
  return { titulo, descricao, prioridade: f.prioridade, data_vencimento: validDate(f.data_vencimento), responsavel_id, tags };
}
function gravarTags(id, tags) {
  db.prepare('DELETE FROM kanban_tags WHERE card_id = ?').run(id);
  for (const t of tags) db.prepare('INSERT INTO kanban_tags (card_id, tag) VALUES (?,?)').run(id, t);
}
const validarArquivos = files => files.map(f => {
  if (f.buf.length > LIMITS.arquivo) throw bad(`“${f.name}” passa de ${LIMITS.arquivo / 1024 / 1024} MB`);
  if (!f.buf.length) throw bad(`“${f.name}” está vazio`);
  return { ...f, ...classify(f.name, f.buf) };
});
// tudo ou nada: se algo falhar, os arquivos que já foram para o disco saem junto com a transação
function comArquivos(prontos, fn) {
  const escritos = [];
  const gravar = id => {
    if (arquivosDe(id).length + prontos.length > LIMITS.arquivosPorBloco) throw bad(`No máximo ${LIMITS.arquivosPorBloco} anexos por card`);
    for (const f of prontos) {
      const ext = extOf(f.name), rel = path.posix.join(pasta(id), crypto.randomBytes(12).toString('hex') + (ext ? '.' + ext : ''));
      fs.mkdirSync(path.dirname(absPath(rel)), { recursive: true });
      escritos.push(rel); fs.writeFileSync(absPath(rel), f.buf);
      db.prepare('INSERT INTO kanban_arquivos (card_id, nome, caminho, mime, tipo, tamanho) VALUES (?,?,?,?,?,?)').run(id, safeName(f.name), rel, f.mime, f.tipo, f.buf.length);
    }
  };
  try { return tx(() => fn(gravar)); } catch (e) { escritos.forEach(rm); throw e; }
}

// card novo entra no fim da etapa · origem: { tipo: 'mapa', project_id, node_id } ou { tipo: 'roadmap', item_id }, já conferida por lib/kanban-envio.js
export function createCard(user, quadroId, b, files = [], origem = null) {
  const q = acesso(user.id, quadroId, 'editar'), { tags, ...f } = camposCard(q, b), status = b.status ?? 'backlog', prontos = validarArquivos(files);
  if (!coluna(status)) throw bad('Etapa inválida');
  const { tipo, project_id = null, node_id = null, item_id = null } = origem || {};
  if (tipo && db.prepare('SELECT 1 FROM kanban_origens WHERE quadro_id = ? AND ((project_id = ? AND node_id = ?) OR item_id = ?)').get(q.id, project_id, node_id, item_id)) throw new AuthError(409, 'Já existe um card vinculado neste quadro');
  const id = comArquivos(prontos, gravar => {
    const ordem = db.prepare('SELECT COALESCE(MAX(ordem), 0) + 1 AS n FROM kanban_cards WHERE quadro_id = ? AND status = ?').get(q.id, status).n;
    const cid = Number(db.prepare('INSERT INTO kanban_cards (quadro_id, titulo, descricao, prioridade, data_vencimento, responsavel_id, status, ordem, criado_por, criado_por_nome) VALUES (?,?,?,?,?,?,?,?,?,?)')
      .run(q.id, f.titulo, f.descricao, f.prioridade, f.data_vencimento, f.responsavel_id, status, ordem, user.id, nomeDe(user)).lastInsertRowid);
    gravarTags(cid, tags); gravar(cid);
    if (tipo) db.prepare('INSERT INTO kanban_origens (card_id, quadro_id, tipo, project_id, node_id, item_id, criado_por) VALUES (?,?,?,?,?,?,?)').run(cid, q.id, tipo, project_id, node_id, item_id, user.id);
    const detalhe = [tipo && `enviado do ${tipo === 'mapa' ? 'Mindmap' : 'Roadmap'}`, prontos.length && `anexos: ${prontos.length}`].filter(Boolean).join('; ') || null;
    registrar(user, { id: cid, quadro_id: q.id, titulo: f.titulo }, 'criado', { para: status, detalhe });
    return cid;
  });
  return getCard(user.id, id);
}
// a etapa não muda por aqui: é moveCard. remover: ids de anexos a excluir
export function updateCard(user, id, { remover = [], ...b }, files = []) {
  const { card, quadro } = acessoCard(user.id, id, 'editar'), antes = { ...card, tags: tagsDe(card.id) };
  const { tags, ...f } = camposCard(quadro, b, antes), prontos = validarArquivos(files);
  const fora = new Set((Array.isArray(remover) ? remover : []).map(Number)), sair = arquivosDe(card.id).filter(a => fora.has(a.id));
  const mudou = [];
  if (f.titulo !== antes.titulo) mudou.push('título');
  if (f.descricao !== antes.descricao) mudou.push('descrição');
  if (f.prioridade !== antes.prioridade) mudou.push(`prioridade: ${antes.prioridade} → ${f.prioridade}`);
  if (f.responsavel_id !== antes.responsavel_id) mudou.push(`responsável: ${nomeUsuario(antes.responsavel_id)} → ${nomeUsuario(f.responsavel_id)}`);
  if (f.data_vencimento !== antes.data_vencimento) mudou.push(`vencimento: ${dataBR(antes.data_vencimento)} → ${dataBR(f.data_vencimento)}`);
  if (JSON.stringify(tags) !== JSON.stringify(antes.tags)) mudou.push(`tags: ${tags.join(', ') || 'nenhuma'}`);
  if (sair.length) mudou.push(`anexos removidos: ${sair.length}`);
  if (prontos.length) mudou.push(`anexos adicionados: ${prontos.length}`);
  if (mudou.length) comArquivos(prontos, gravar => {
    db.prepare('UPDATE kanban_cards SET titulo = ?, descricao = ?, prioridade = ?, data_vencimento = ?, responsavel_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
      .run(f.titulo, f.descricao, f.prioridade, f.data_vencimento, f.responsavel_id, card.id);
    gravarTags(card.id, tags);
    for (const a of sair) db.prepare('DELETE FROM kanban_arquivos WHERE id = ?').run(a.id);
    gravar(card.id);
    registrar(user, { ...card, titulo: f.titulo }, 'editado', { detalhe: mudou.join('; ') });
  });
  sair.forEach(a => rm(a.caminho));
  return getCard(user.id, card.id);
}
// antesDe: id do card que fica logo abaixo (vazio = fim da etapa). Os cards escondidos por um filtro da tela mantêm a posição
export function moveCard(user, id, { status, antesDe }) {
  const { card } = acessoCard(user.id, id, 'editar');
  if (!coluna(status)) throw bad(`Etapa inválida: use ${COLUNAS.map(c => c.key).join(', ')}`);
  tx(() => {
    const ids = db.prepare('SELECT id FROM kanban_cards WHERE quadro_id = ? AND status = ? AND id != ? ORDER BY ordem, id').all(card.quadro_id, status, card.id).map(c => c.id);
    const k = antesDe ? ids.indexOf(Number(antesDe)) : -1;
    ids.splice(k < 0 ? ids.length : k, 0, card.id);
    if (status !== card.status) {   // só reordenar dentro da etapa não conta como movimentação
      db.prepare('UPDATE kanban_cards SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(status, card.id);
      registrar(user, card, 'movido', { de: card.status, para: status });
    }
    const set = db.prepare('UPDATE kanban_cards SET ordem = ? WHERE id = ?');
    ids.forEach((cid, i) => set.run(i + 1, cid));
  });
}
export function deleteCard(user, id) {
  const { card } = acessoCard(user.id, id, 'editar');
  tx(() => { db.prepare('DELETE FROM kanban_cards WHERE id = ?').run(card.id); registrar(user, card, 'excluido', { de: card.status }); });
  removeCardFiles(card.id);
}
export const getFile = (uid, id, fid) => db.prepare('SELECT * FROM kanban_arquivos WHERE id = ? AND card_id = ?').get(Number(fid), acessoCard(uid, id).card.id);

// o que a IA (✦) pode saber do quadro: nome, descrição, tags mais usadas e títulos recentes. Só para quem pode editar
export function boardContext(uid, id, nivel) {
  const q = acesso(uid, id, nivel);
  return {
    nome: q.nome, descricao: q.descricao,
    tags: db.prepare('SELECT t.tag FROM kanban_tags t JOIN kanban_cards c ON c.id = t.card_id WHERE c.quadro_id = ? GROUP BY LOWER(t.tag) ORDER BY COUNT(*) DESC, t.tag LIMIT 30').all(q.id).map(t => t.tag),
    titulos: db.prepare('SELECT titulo FROM kanban_cards WHERE quadro_id = ? ORDER BY updated_at DESC, id DESC LIMIT 20').all(q.id).map(c => c.titulo),
  };
}

/* ---------- compartilhamento (só o dono) ---------- */
export const boardForInvite = (uid, id) => acesso(uid, id, 'dono');
export function shareInfo(uid, id) {
  const q = acesso(uid, id, 'dono');
  return {
    uuid: q.uuid, visibilidade: q.visibilidade,
    membros: db.prepare('SELECT u.id AS user_id, u.nome, u.sobrenome, u.email, m.papel FROM kanban_membros m JOIN users u ON u.id = m.user_id WHERE m.quadro_id = ? ORDER BY m.created_at').all(q.id),
    convites: db.prepare("SELECT id, email, expires_at FROM kanban_convites WHERE quadro_id = ? AND status = 'pendente' ORDER BY id DESC").all(q.id)
      .map(c => ({ ...c, expirado: c.expires_at < Math.floor(Date.now() / 1000) })),
  };
}
// { visibilidade } · { membro: userId, papel: 'leitor' | 'editor' }
export function updateShare(uid, id, b) {
  const q = acesso(uid, id, 'dono');
  if (b.membro) {
    if (!['leitor', 'editor'].includes(b.papel)) throw bad('papel inválido');
    db.prepare('UPDATE kanban_membros SET papel = ? WHERE quadro_id = ? AND user_id = ?').run(b.papel, q.id, Number(b.membro));
  } else {
    if (!VISIBILIDADES.includes(b.visibilidade)) throw bad('visibilidade inválida');
    db.prepare('UPDATE kanban_quadros SET visibilidade = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(b.visibilidade, q.id);
  }
  return shareInfo(uid, q.id);
}
// { membro: userId } tira a pessoa do quadro · { convite: id } revoga o convite pendente
export function removeShare(uid, id, b) {
  const q = acesso(uid, id, 'dono');
  if (b.membro) db.prepare('DELETE FROM kanban_membros WHERE quadro_id = ? AND user_id = ?').run(q.id, Number(b.membro));
  if (b.convite) db.prepare("DELETE FROM kanban_convites WHERE quadro_id = ? AND id = ? AND status = 'pendente'").run(q.id, Number(b.convite));
  return shareInfo(uid, q.id);
}

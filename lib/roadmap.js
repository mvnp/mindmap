// Roadmap (gerador de roteiros): projetos → categorias → roadmaps, com diretivas avaliadas de 0 a 10, arquivos e links.
// É uma ferramenta à parte do mapa mental: tabelas próprias (roadmap_*). Cada projeto é de UM usuário e pode ser compartilhado como um mapa:
// visibilidade, convites por e-mail e papel leitor/editor (lib/share.js). As categorias continuam sendo de quem as criou: o projeto usa as do dono.
// Cada projeto tem a sua chave da API, modelo e prompt; sem chave própria, usa a chave do assistente do usuário.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { db, tx, HttpError, VISIBILIDADES } from './db.js';
import { AuthError, withAuth } from './auth.js';
import { MODELS, EFFORTS, MODELO_PADRAO, EFFORT_PADRAO, podeEscolherModelo, escolhaDeModelo, validModel, validEffort, sealKey, clientWith, userKeyEnc } from './ai.js';
import { LIMITS, classify, extOf, safeName, absPath, rm } from './conteudo.js';

db.exec(`
CREATE TABLE IF NOT EXISTS roadmap_categorias (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  nome TEXT NOT NULL COLLATE NOCASE,
  cor TEXT NOT NULL DEFAULT '#e5484d',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (user_id, nome)
);
CREATE TABLE IF NOT EXISTS roadmap_projetos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  categoria_id INTEGER REFERENCES roadmap_categorias(id) ON DELETE SET NULL,
  nome TEXT NOT NULL,
  descricao TEXT NOT NULL DEFAULT '',
  api_key_enc TEXT,                             -- chave da API só deste projeto (AES-256-GCM); nula = usa a do usuário (ai_settings)
  api_key_hint TEXT,
  model TEXT NOT NULL DEFAULT 'claude-haiku-5-5',
  effort TEXT NOT NULL DEFAULT 'medium',
  prompt TEXT NOT NULL DEFAULT '',
  design_prompt TEXT NOT NULL DEFAULT '',       -- identidade visual: abre o prompt das capas (lib/roadmap-capa.js)
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS roadmap_itens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  projeto_id INTEGER NOT NULL REFERENCES roadmap_projetos(id) ON DELETE CASCADE,
  categoria_id INTEGER REFERENCES roadmap_categorias(id) ON DELETE SET NULL,
  titulo TEXT NOT NULL DEFAULT '',
  resumo TEXT NOT NULL DEFAULT '',
  conteudo TEXT NOT NULL DEFAULT '',            -- HTML do bloco de notas (higienizado no navegador ao mostrar e ao salvar)
  formato TEXT NOT NULL DEFAULT '',             -- especificações do roteiro: o que a IA usa para escrever
  duracao TEXT NOT NULL DEFAULT '',
  publico TEXT NOT NULL DEFAULT '',
  objetivo TEXT NOT NULL DEFAULT '',
  tom TEXT NOT NULL DEFAULT '',
  briefing TEXT NOT NULL DEFAULT '',
  avaliado_hash TEXT,                           -- impressão do texto que foi avaliado: se o texto mudou, a nota está desatualizada
  avaliado_em TEXT,
  ordem INTEGER,                                -- posição manual na lista do projeto
  data TEXT,                                    -- dia no calendário (AAAA-MM-DD)
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_roadmap_itens_p ON roadmap_itens(projeto_id);
CREATE TABLE IF NOT EXISTS roadmap_arquivos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL REFERENCES roadmap_itens(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  caminho TEXT NOT NULL,
  mime TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('texto', 'imagem', 'pdf', 'audio', 'video')),
  tamanho INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_roadmap_arquivos_i ON roadmap_arquivos(item_id);
CREATE TABLE IF NOT EXISTS roadmap_links (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL REFERENCES roadmap_itens(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL CHECK (tipo IN ('link', 'youtube')),
  url TEXT NOT NULL,
  titulo TEXT NOT NULL DEFAULT '',
  video_id TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_roadmap_links_i ON roadmap_links(item_id);
CREATE TABLE IF NOT EXISTS roadmap_diretivas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  projeto_id INTEGER NOT NULL REFERENCES roadmap_projetos(id) ON DELETE CASCADE,
  grupo TEXT NOT NULL CHECK (grupo IN ('marketing', 'engajamento', 'fidelizacao')),
  nome TEXT NOT NULL,
  descricao TEXT NOT NULL DEFAULT '',           -- o que precisa acontecer para merecer 10
  peso INTEGER NOT NULL DEFAULT 3 CHECK (peso BETWEEN 1 AND 5),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_roadmap_diretivas_p ON roadmap_diretivas(projeto_id);
CREATE TABLE IF NOT EXISTS roadmap_avaliacoes (
  item_id INTEGER NOT NULL REFERENCES roadmap_itens(id) ON DELETE CASCADE,
  diretiva_id INTEGER NOT NULL REFERENCES roadmap_diretivas(id) ON DELETE CASCADE,
  nota REAL NOT NULL CHECK (nota BETWEEN 0 AND 10),
  justificativa TEXT NOT NULL DEFAULT '',
  sugestao TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (item_id, diretiva_id)
);
CREATE TABLE IF NOT EXISTS roadmap_funcionalidades (   -- antiga: hoje tudo fica em funcionalidades (lib/funcionalidades.js). Só recebe backups de antes
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  titulo TEXT NOT NULL UNIQUE,
  descricao TEXT NOT NULL,
  importancia INTEGER NOT NULL CHECK (importancia BETWEEN 1 AND 10),
  checked INTEGER NOT NULL DEFAULT 0,
  explicacao_ia TEXT                            -- texto bruto para colar numa IA
);`);

// Mudança de esquema que roda uma vez só. O build abre o banco em vários processos ao mesmo tempo: BEGIN IMMEDIATE pega a escrita
// já no início (os outros esperam, pelo busy_timeout de lib/db.js) e, lá dentro, confere de novo se ainda precisa
function migrar(precisa, fazer) {
  if (!precisa()) return;
  db.exec('BEGIN IMMEDIATE');
  try { if (precisa()) fazer(); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; }
}

// banco criado antes da ordem manual: cria a coluna e começa pela ordem natural (categoria, título: "2." antes de "10.")
if (!db.prepare('PRAGMA table_info(roadmap_itens)').all().some(c => c.name === 'ordem')) {
  tx(() => {
    db.exec('ALTER TABLE roadmap_itens ADD COLUMN ordem INTEGER');
    const cmp = (a, b) => (a || '\uffff').localeCompare(b || '\uffff', 'pt-BR', { numeric: true, sensitivity: 'base' }), set = db.prepare('UPDATE roadmap_itens SET ordem = ? WHERE id = ?'), pos = {};
    db.prepare('SELECT i.id, i.projeto_id AS p, i.titulo, c.nome AS cat FROM roadmap_itens i LEFT JOIN roadmap_categorias c ON c.id = i.categoria_id').all()
      .sort((a, b) => !a.cat - !b.cat || cmp(a.cat, b.cat) || cmp(a.titulo, b.titulo) || a.id - b.id).forEach(i => set.run(pos[i.p] = (pos[i.p] || 0) + 1, i.id));
  });
}
// banco criado antes dos vídeos: o CHECK do tipo não aceita 'video'. O SQLite não altera CHECK: recria a tabela com os mesmos dados
const semVideo = () => !/'video'/.test(db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'roadmap_arquivos'").get().sql);
migrar(semVideo, () => db.exec(`CREATE TABLE roadmap_arquivos_v (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL REFERENCES roadmap_itens(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  caminho TEXT NOT NULL,
  mime TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('texto', 'imagem', 'pdf', 'audio', 'video')),
  tamanho INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO roadmap_arquivos_v (id, item_id, nome, caminho, mime, tipo, tamanho, created_at) SELECT id, item_id, nome, caminho, mime, tipo, tamanho, created_at FROM roadmap_arquivos;
DROP TABLE roadmap_arquivos;
ALTER TABLE roadmap_arquivos_v RENAME TO roadmap_arquivos;
CREATE INDEX IF NOT EXISTS idx_roadmap_arquivos_i ON roadmap_arquivos(item_id);`));
if (!db.prepare('PRAGMA table_info(roadmap_itens)').all().some(c => c.name === 'data')) db.exec('ALTER TABLE roadmap_itens ADD COLUMN data TEXT');

if (!db.prepare('PRAGMA table_info(roadmap_projetos)').all().some(c => c.name === 'design_prompt')) db.exec("ALTER TABLE roadmap_projetos ADD COLUMN design_prompt TEXT NOT NULL DEFAULT ''");

// compartilhamento: endereço único (/roadmap?u=<uuid>), visibilidade e pessoas, com as mesmas regras dos mapas e dos quadros do Kanban
const temColuna = c => db.prepare('PRAGMA table_info(roadmap_projetos)').all().some(x => x.name === c);
migrar(() => !temColuna('uuid') || !temColuna('visibilidade') || !!db.prepare('SELECT 1 FROM roadmap_projetos WHERE uuid IS NULL').get(), () => {
  if (!temColuna('uuid')) db.exec('ALTER TABLE roadmap_projetos ADD COLUMN uuid TEXT');
  if (!temColuna('visibilidade')) db.exec("ALTER TABLE roadmap_projetos ADD COLUMN visibilidade TEXT NOT NULL DEFAULT 'privado'");   // privado | convidados | publico
  const set = db.prepare('UPDATE roadmap_projetos SET uuid = ? WHERE id = ?');
  db.prepare('SELECT id FROM roadmap_projetos WHERE uuid IS NULL').all().forEach(p => set.run(crypto.randomUUID(), p.id));
});
db.exec(`
CREATE UNIQUE INDEX IF NOT EXISTS idx_roadmap_projetos_uuid ON roadmap_projetos(uuid);
CREATE TABLE IF NOT EXISTS roadmap_membros (
  projeto_id INTEGER NOT NULL REFERENCES roadmap_projetos(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  papel TEXT NOT NULL DEFAULT 'leitor' CHECK (papel IN ('leitor', 'editor')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (projeto_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_roadmap_membros_u ON roadmap_membros(user_id);
CREATE TABLE IF NOT EXISTS roadmap_convites (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  projeto_id INTEGER NOT NULL REFERENCES roadmap_projetos(id) ON DELETE CASCADE,
  email TEXT NOT NULL COLLATE NOCASE,
  token_hash TEXT NOT NULL UNIQUE,
  invited_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'aceito')),
  expires_at INTEGER NOT NULL,
  accepted_user_id INTEGER,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);`);

export const MAX_PROMPT = 20000;   // prompt e design prompt do projeto
export const GRUPOS = ['marketing', 'engajamento', 'fidelizacao'];
// diretivas de um projeto novo (o usuário e a IA podem mudar depois)
const DIRETIVAS_PADRAO = [
  ['marketing', 'Gancho inicial', 5, 'Os primeiros segundos prendem: promessa, pergunta, contraste ou curiosidade específica, sem introdução morna.'],
  ['marketing', 'Proposta de valor', 5, 'Fica claro o que a pessoa ganha e por que vale mais do que as alternativas.'],
  ['marketing', 'Chamada para ação', 5, 'Há um próximo passo único, específico e fácil, no momento certo.'],
  ['marketing', 'Foco no público-alvo', 4, 'Fala com uma pessoa bem definida: usa as dores, desejos e palavras dela.'],
  ['marketing', 'Prova e credibilidade', 3, 'Sustenta o que afirma com exemplos, dados, demonstração ou experiência, sem inventar.'],
  ['engajamento', 'Retenção e ritmo', 5, 'Cada trecho puxa o seguinte: cortes, variação e curiosidade aberta, sem enrolação nem repetição.'],
  ['engajamento', 'Conexão emocional', 4, 'Conta uma história ou situação em que o público se reconhece e sente algo.'],
  ['engajamento', 'Linguagem falada', 3, 'Soa natural em voz alta: frases curtas, concretas e sem jargão desnecessário.'],
  ['engajamento', 'Convite à interação', 3, 'Dá um motivo real para comentar, responder, salvar ou compartilhar.'],
  ['fidelizacao', 'Entrega de valor', 4, 'Quem assiste até o fim leva algo útil, mesmo sem comprar.'],
  ['fidelizacao', 'Motivo para voltar', 4, 'Deixa uma ponte para o próximo conteúdo: série, promessa futura ou continuidade.'],
  ['fidelizacao', 'Identidade da marca', 3, 'Tem um jeito próprio e reconhecível, coerente com o tom e os valores do projeto.'],
  ['fidelizacao', 'Pertencimento', 2, 'Faz a pessoa se sentir parte de um grupo, causa ou comunidade.'],
];

/* ---------- utilidades ---------- */
const bad = msg => new AuthError(400, msg);
const missing = () => new AuthError(404, 'não encontrado');
const text = (v, max, nome) => {
  const t = String(v ?? '');
  if (t.length > max) throw bad(`${nome}: o limite é de ${max} caracteres (veio com ${t.length})`);
  return t;
};
// só os campos enviados entram no UPDATE
function update(table, id, sets) {
  const keys = Object.keys(sets);
  if (keys.length) db.prepare(`UPDATE ${table} SET ${keys.map(k => `${k} = ?`).join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(...keys.map(k => sets[k]), id);
}

// rota protegida: exige login e devolve os erros previstos como JSON. fn(ctx) = { user, params (ids já resolvidos), req } · opts: as de withAuth
export const route = (fn, opts) => withAuth(async (req, { params }, user) => {
  try { return Response.json(await fn({ req, user, params: await params, body: () => req.json() }) ?? { ok: true }); }
  catch (e) {
    if (e instanceof AuthError || e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof SyntaxError) return Response.json({ error: 'requisição inválida' }, { status: 400 });
    console.error('api:', e);
    return Response.json({ error: 'erro interno' }, { status: 500 });
  }
}, opts);

/* ---------- acesso ---------- */
// 'owner' | 'editor' | 'viewer' | null, com as mesmas regras de projectRole (lib/db.js) e dos quadros do Kanban
function papelEm(uid, p) {
  if (p.user_id === uid) return 'owner';
  if (p.visibilidade === 'privado') return null;
  const m = db.prepare('SELECT papel FROM roadmap_membros WHERE projeto_id = ? AND user_id = ?').get(p.id, uid);
  if (m) return m.papel === 'editor' ? 'editor' : 'viewer';
  return p.visibilidade === 'publico' ? 'viewer' : null;
}
// nivel: 'ver' | 'editar' | 'dono'. Quem não enxerga o projeto recebe "não encontrado": não revela que ele existe
function acesso(uid, p, nivel) {
  const papel = p && papelEm(uid, p);
  if (!papel) throw missing();
  if (nivel === 'dono' && papel !== 'owner') throw new AuthError(403, 'Só o dono do projeto pode fazer isso');
  if (nivel === 'editar' && papel === 'viewer') throw new AuthError(403, 'Você tem acesso somente de leitura neste projeto');
  return papel;
}
const ownProject = (uid, id, nivel = 'dono') => { const p = db.prepare('SELECT * FROM roadmap_projetos WHERE id = ?').get(Number(id)); acesso(uid, p, nivel); return p; };
// o roadmap e o projeto dele (o dono do projeto é quem manda nas categorias)
function ownItem(uid, id, nivel = 'editar') {
  const i = db.prepare('SELECT * FROM roadmap_itens WHERE id = ?').get(Number(id)); if (!i) throw missing();
  ownProject(uid, i.projeto_id, nivel);
  return i;
}
const donoDe = pid => db.prepare('SELECT user_id FROM roadmap_projetos WHERE id = ?').get(pid).user_id;
// papel de quem pede no projeto deste roadmap (null = não vê); para o Kanban saber se mostra a origem de um card
export function papelNoItem(uid, itemId) {
  const p = db.prepare('SELECT p.* FROM roadmap_projetos p JOIN roadmap_itens i ON i.projeto_id = p.id WHERE i.id = ?').get(Number(itemId));
  return p ? papelEm(uid, p) : null;
}
// ids dos roadmaps que a pessoa enxerga pelo projeto ser dela ou por ter aceitado um convite (o "?" é o id dela, duas vezes)
export const ITENS_VISIVEIS = `SELECT i.id FROM roadmap_itens i JOIN roadmap_projetos p ON p.id = i.projeto_id WHERE p.user_id = ?
  OR (p.visibilidade != 'privado' AND EXISTS (SELECT 1 FROM roadmap_membros m WHERE m.projeto_id = p.id AND m.user_id = ?))`;
const ownCat = (uid, id) => { const c = db.prepare('SELECT * FROM roadmap_categorias WHERE id = ? AND user_id = ?').get(Number(id), uid); if (!c) throw missing(); return c; };
// dono: de quem são as categorias que valem (o dono do projeto)
const catId = (dono, v) => {
  if (v == null || v === '') return null;
  const c = db.prepare('SELECT id FROM roadmap_categorias WHERE id = ? AND user_id = ?').get(Number(v), dono);
  if (!c) throw bad('Categoria inválida: use uma das categorias do dono do projeto');
  return c.id;
};

/* ---------- categorias (valem para projetos e para roadmaps) ---------- */
export const listCategories = uid => db.prepare('SELECT id, nome, cor FROM roadmap_categorias WHERE user_id = ? ORDER BY nome').all(uid);
const catFields = b => {
  const nome = text(b.nome, 60, 'Nome').trim(); if (!nome) throw bad('Informe o nome da categoria');
  return { nome, cor: /^#[0-9a-f]{6}$/i.test(b.cor || '') ? b.cor : '#e5484d' };
};
const unique = fn => { try { return fn(); } catch (e) { if (/UNIQUE/.test(e.message)) throw new AuthError(409, 'Já existe uma categoria com esse nome'); throw e; } };
export function createCategory(uid, b) {
  const c = catFields(b);
  const r = unique(() => db.prepare('INSERT INTO roadmap_categorias (user_id, nome, cor) VALUES (?,?,?)').run(uid, c.nome, c.cor));
  return { id: Number(r.lastInsertRowid), ...c };
}
export function updateCategory(uid, id, b) {
  const cur = ownCat(uid, id), c = catFields({ ...cur, ...b });
  unique(() => db.prepare('UPDATE roadmap_categorias SET nome = ?, cor = ? WHERE id = ?').run(c.nome, c.cor, cur.id));
  return { id: cur.id, ...c };
}
export const deleteCategory = (uid, id) => { db.prepare('DELETE FROM roadmap_categorias WHERE id = ?').run(ownCat(uid, id).id); };

/* ---------- projetos ---------- */
const nomeDe = u => `${u.nome} ${u.sobrenome || ''}`.trim();
function publicProject(uid, p) {
  const papel = papelEm(uid, p), dono = papel === 'owner' ? null : db.prepare('SELECT nome, sobrenome FROM users WHERE id = ?').get(p.user_id);
  return {
    id: p.id, uuid: p.uuid, user_id: p.user_id, papel, dono: dono && nomeDe(dono), visibilidade: p.visibilidade,
    nome: p.nome, descricao: p.descricao, categoria_id: p.categoria_id, model: p.model, effort: p.effort, prompt: p.prompt, design_prompt: p.design_prompt,
    // a chave em si nunca sai do servidor; a dica dela, só para o dono
    temChavePropria: !!p.api_key_enc, dicaChave: papel === 'owner' ? p.api_key_hint : null, temChave: !!(p.api_key_enc || userKeyEnc(uid)),
    podeModelo: podeEscolherModelo(uid, p.api_key_enc || userKeyEnc(uid)),
  };
}
const listDirectives = pid => db.prepare('SELECT id, grupo, nome, descricao, peso FROM roadmap_diretivas WHERE projeto_id = ? ORDER BY peso DESC, id').all(pid);
// nota geral = média das diretivas avaliadas, ponderada pelo peso
const NOTA = `(SELECT ROUND(SUM(a.nota * d.peso) / SUM(d.peso), 1) FROM roadmap_avaliacoes a JOIN roadmap_diretivas d ON d.id = a.diretiva_id WHERE a.item_id = i.id)`;
const hashOf = i => crypto.createHash('sha256').update(JSON.stringify([i.titulo, i.resumo, i.conteudo])).digest('hex').slice(0, 24);
const listItems = pid => db.prepare(`SELECT i.id, i.projeto_id, i.categoria_id, i.titulo, i.resumo, i.formato, i.data, i.updated_at, ${NOTA} AS nota FROM roadmap_itens i WHERE i.projeto_id = ? ORDER BY i.ordem IS NULL, i.ordem, i.id`).all(pid);

// tudo o que a tela precisa para montar a sidebar: os meus projetos e, depois, os que compartilharam comigo.
// extra: { uuid } ou { projeto: id } de um projeto público aberto pelo link, que entra na lista marcado como avulso
export function overview(uid, extra = {}) {
  const lista = db.prepare(`SELECT * FROM roadmap_projetos p WHERE p.user_id = ?
    OR (p.visibilidade != 'privado' AND EXISTS (SELECT 1 FROM roadmap_membros m WHERE m.projeto_id = p.id AND m.user_id = ?))
    ORDER BY p.user_id != ?, p.id DESC`).all(uid, uid, uid);
  const de = extra.uuid ? db.prepare('SELECT * FROM roadmap_projetos WHERE uuid = ?').get(String(extra.uuid)) : extra.projeto ? db.prepare('SELECT * FROM roadmap_projetos WHERE id = ?').get(Number(extra.projeto)) : null;
  const avulso = de && !lista.some(p => p.id === de.id) && papelEm(uid, de) ? de : null;
  const projetos = [...lista, ...(avulso ? [avulso] : [])];
  // categorias: as minhas e as dos donos dos projetos compartilhados comigo (cada projeto usa as do dono)
  const donos = [...new Set([uid, ...projetos.map(p => p.user_id)])];
  return {
    categorias: db.prepare(`SELECT id, user_id, nome, cor FROM roadmap_categorias WHERE user_id IN (${donos.map(() => '?').join(', ')}) ORDER BY nome`).all(...donos),
    projetos: projetos.map(p => ({ ...publicProject(uid, p), ...(p === avulso && { avulso: true }), diretivas: listDirectives(p.id), itens: listItems(p.id) })),
    temChaveUsuario: !!userKeyEnc(uid), podeModelo: podeEscolherModelo(uid, userKeyEnc(uid)),   // projeto novo, ainda sem token
    opcoes: { models: MODELS, efforts: EFFORTS, modelo: MODELO_PADRAO, effort: EFFORT_PADRAO, maxPrompt: MAX_PROMPT },
  };
}
// p: o projeto como está (nada = novo)
function projectFields(uid, b, p = { model: MODELO_PADRAO, effort: EFFORT_PADRAO, api_key_enc: null }) {
  const f = {};
  if (b.nome !== undefined) { f.nome = text(b.nome, 120, 'Nome').trim(); if (!f.nome) throw bad('Informe o nome do projeto'); }
  if (b.descricao !== undefined) f.descricao = text(b.descricao, 2000, 'Descrição');
  if (b.categoria_id !== undefined) f.categoria_id = catId(uid, b.categoria_id);   // só o dono configura o projeto: as categorias são as dele
  if (b.model !== undefined) { if (!validModel(b.model)) throw bad('Modelo inválido'); f.model = b.model; }
  if (b.effort !== undefined) { if (!validEffort(b.effort)) throw bad('Nível de raciocínio inválido'); f.effort = b.effort; }
  if (b.prompt !== undefined) f.prompt = text(b.prompt, MAX_PROMPT, 'Prompt');
  if (b.design_prompt !== undefined) f.design_prompt = text(b.design_prompt, MAX_PROMPT, 'Design prompt');
  const key = typeof b.apiKey === 'string' ? b.apiKey.trim() : '';
  if (b.removerChave) { f.api_key_enc = null; f.api_key_hint = null; }
  else if (key) { const s = sealKey(key); f.api_key_enc = s.enc; f.api_key_hint = s.hint; }
  const doUsuario = userKeyEnc(uid), enc = f.api_key_enc === undefined ? p.api_key_enc : f.api_key_enc;
  return { ...f, ...escolhaDeModelo(uid, { model: p.model, effort: p.effort, enc: p.api_key_enc || doUsuario }, { model: f.model ?? p.model, effort: f.effort ?? p.effort, enc: enc || doUsuario }) };
}
export function createProject(uid, b) {
  const f = projectFields(uid, { ...b, nome: b.nome ?? '' });
  return tx(() => {
    const cols = ['user_id', 'uuid', ...Object.keys(f)];
    const pid = Number(db.prepare(`INSERT INTO roadmap_projetos (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).run(uid, crypto.randomUUID(), ...Object.values(f)).lastInsertRowid);
    const ins = db.prepare('INSERT INTO roadmap_diretivas (projeto_id, grupo, nome, peso, descricao) VALUES (?,?,?,?,?)');
    for (const d of DIRETIVAS_PADRAO) ins.run(pid, ...d);
    return publicProject(uid, ownProject(uid, pid));
  });
}
export function updateProject(uid, id, b) {
  const p = ownProject(uid, id);
  update('roadmap_projetos', p.id, projectFields(uid, b, p));
  return publicProject(uid, ownProject(uid, p.id));
}
const itemDir = id => path.posix.join('roadmap', String(id));
export const removeItemFiles = id => { try { fs.rmSync(absPath(itemDir(id)), { recursive: true, force: true }); } catch {} };
export function deleteProject(uid, id) {
  const p = ownProject(uid, id), items = listItems(p.id);
  db.prepare('DELETE FROM roadmap_projetos WHERE id = ?').run(p.id);
  items.forEach(i => removeItemFiles(i.id));
}
// cliente da Anthropic com a chave e o modelo DO PROJETO (quem edita um projeto compartilhado usa a chave dele; sem ela, a do próprio assistente)
export function projectClient(uid, id) {
  const p = ownProject(uid, id, 'editar'), enc = p.api_key_enc || userKeyEnc(uid);
  if (!enc) throw bad('Cadastre o token da API nas configurações (⚙) do projeto.');
  return { client: clientWith(enc), settings: p };
}
// cliente para sugerir textos de campos: vale o que está no formulário (token e modelo ainda não salvos), depois o projeto, depois a chave do usuário
export function aiFor(uid, { projeto, apiKey, model, effort }) {
  const p = projeto ? ownProject(uid, projeto, 'editar') : null, key = typeof apiKey === 'string' ? apiKey.trim() : '';
  const enc = key ? sealKey(key).enc : p?.api_key_enc || userKeyEnc(uid);
  if (!enc) throw bad('Para usar a IA, informe o token da API do projeto.');
  const livre = podeEscolherModelo(uid, enc);   // com chave emprestada vale o modelo salvo, não o do formulário
  return { client: clientWith(enc), projeto: p, settings: { model: livre && validModel(model) ? model : p?.model || MODELO_PADRAO, effort: livre && validEffort(effort) ? effort : p?.effort || EFFORT_PADRAO } };
}

/* ---------- diretivas ---------- */
// b: { salvar: [{ id?, grupo, nome, descricao, peso }], remover: [id] } · com id altera, sem id cria. Quem não foi citado fica como está.
export function saveDirectives(uid, pid, b) {
  const p = ownProject(uid, pid, 'editar');
  return tx(() => {
    const cur = new Map(listDirectives(p.id).map(d => [d.id, d]));
    for (const id of (Array.isArray(b.remover) ? b.remover : []).map(Number)) { if (!cur.delete(id)) throw bad(`diretiva ${id} não existe neste projeto`); db.prepare('DELETE FROM roadmap_diretivas WHERE id = ?').run(id); }
    for (const raw of Array.isArray(b.salvar) ? b.salvar : []) {
      const old = raw.id != null ? cur.get(Number(raw.id)) : null;
      if (raw.id != null && !old) throw bad(`diretiva ${raw.id} não existe neste projeto`);
      const d = { grupo: 'marketing', peso: 3, descricao: '', ...old, ...raw };
      const nome = text(d.nome, 80, 'Nome da diretiva').trim(), peso = Number(d.peso);
      if (!nome) throw bad('Toda diretiva precisa de um nome');
      if (!GRUPOS.includes(d.grupo)) throw bad(`grupo inválido: use ${GRUPOS.join(', ')}`);
      if (!Number.isInteger(peso) || peso < 1 || peso > 5) throw bad('o peso vai de 1 a 5');
      const desc = text(d.descricao, 500, 'Descrição da diretiva').trim();
      if (old) {
        db.prepare('UPDATE roadmap_diretivas SET grupo = ?, nome = ?, descricao = ?, peso = ? WHERE id = ?').run(d.grupo, nome, desc, peso, old.id);
        // mudou o critério: a nota antiga não vale mais para ele (mudar só o peso mantém a nota)
        if (nome !== old.nome || desc !== old.descricao) db.prepare('DELETE FROM roadmap_avaliacoes WHERE diretiva_id = ?').run(old.id);
      } else db.prepare('INSERT INTO roadmap_diretivas (projeto_id, grupo, nome, descricao, peso) VALUES (?,?,?,?,?)').run(p.id, d.grupo, nome, desc, peso);
    }
    const list = listDirectives(p.id);
    if (!list.length) throw bad('O projeto precisa de ao menos uma diretiva');
    if (list.length > 40) throw bad('No máximo 40 diretivas por projeto');
    return list;
  });
}

/* ---------- roadmaps ---------- */
const ITEM_TEXT = { titulo: [200, 'Título'], resumo: [4000, 'Resumo'], conteudo: [LIMITS.corpo, 'Conteúdo'], formato: [80, 'Formato'], duracao: [80, 'Duração'], publico: [500, 'Público-alvo'], objetivo: [500, 'Objetivo'], tom: [200, 'Tom de voz'], briefing: [10000, 'Especificações'] };
// dono: o dono do projeto, de quem são as categorias
function itemFields(dono, b) {
  const f = {};
  for (const [k, [max, nome]] of Object.entries(ITEM_TEXT)) if (b[k] !== undefined) f[k] = text(b[k], max, nome);
  if (b.categoria_id !== undefined) f.categoria_id = catId(dono, b.categoria_id);
  if (b.data !== undefined) f.data = validDate(b.data);
  return f;
}
// dia do calendário: AAAA-MM-DD que exista de verdade; vazio = sem data
export function validDate(v) {
  const s = String(v ?? '').trim(); if (!s) return null;
  const d = /^20\d\d-\d\d-\d\d$/.test(s) ? new Date(`${s}T00:00:00Z`) : null;
  if (!d || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) throw bad(`Data inválida: "${s.slice(0, 20)}" (use AAAA-MM-DD)`);
  return s;
}
const filesOf = id => db.prepare('SELECT id, nome, caminho, mime, tipo, tamanho FROM roadmap_arquivos WHERE item_id = ? ORDER BY id').all(id);
const linksOf = id => db.prepare('SELECT id, tipo, url, titulo, video_id FROM roadmap_links WHERE item_id = ? ORDER BY id').all(id);

export function getItem(uid, id) {
  const i = ownItem(uid, id, 'ver');
  const { avaliado_hash, ...rest } = i;
  return {
    ...rest,
    nota: db.prepare(`SELECT ${NOTA} AS n FROM roadmap_itens i WHERE i.id = ?`).get(i.id).n,
    desatualizada: !!avaliado_hash && avaliado_hash !== hashOf(i),   // o texto mudou depois da última avaliação
    avaliacoes: db.prepare('SELECT diretiva_id, nota, justificativa, sugestao FROM roadmap_avaliacoes WHERE item_id = ?').all(i.id),
    arquivos: filesOf(i.id).map(({ caminho, ...f }) => f),
    links: linksOf(i.id),
  };
}
export function createItem(uid, pid, b) {
  const p = ownProject(uid, pid, 'editar'), f = itemFields(p.user_id, b);
  f.titulo = (f.titulo || '').trim() || 'Novo roadmap';
  f.ordem = db.prepare('SELECT COALESCE(MAX(ordem), 0) + 1 AS n FROM roadmap_itens WHERE projeto_id = ?').get(p.id).n;   // entra no fim da lista
  const cols = ['projeto_id', ...Object.keys(f)];
  const r = db.prepare(`INSERT INTO roadmap_itens (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).run(p.id, ...Object.values(f));
  return getItem(uid, Number(r.lastInsertRowid));
}
export function updateItem(uid, id, b) {
  const i = ownItem(uid, id);
  update('roadmap_itens', i.id, itemFields(donoDe(i.projeto_id), b));
  return getItem(uid, i.id);
}
// ids na ordem nova; os que não foram citados (ex.: criados em outra aba) ficam no fim, na ordem em que estavam
export function reorderItems(uid, pid, ids) {
  const p = ownProject(uid, pid, 'editar'), cur = listItems(p.id).map(i => i.id);
  if (!Array.isArray(ids) || !ids.length) throw bad('informe os ids na ordem nova');
  const want = [...new Set(ids.map(Number))], alheio = want.filter(id => !cur.includes(id));
  if (alheio.length) throw bad(`não existe neste projeto: ${alheio.slice(0, 20).join(', ')}`);
  const list = [...want, ...cur.filter(id => !want.includes(id))], set = db.prepare('UPDATE roadmap_itens SET ordem = ? WHERE id = ?');
  tx(() => list.forEach((id, k) => set.run(k + 1, id)));
  return { ids: list };
}
export function deleteItem(uid, id) {
  const i = ownItem(uid, id);
  db.prepare('DELETE FROM roadmap_itens WHERE id = ?').run(i.id);
  removeItemFiles(i.id);
}

// notas: [{ diretiva_id, nota, justificativa, sugestao }] · substituir: apaga as notas que não vieram (usado ao desfazer)
export function saveEvaluation(uid, id, { notas, substituir, desatualizada }) {
  const i = ownItem(uid, id);
  if (!Array.isArray(notas) || (!notas.length && !substituir)) throw bad('informe as notas');
  const valid = new Set(listDirectives(i.projeto_id).map(d => d.id));
  tx(() => {
    if (substituir) db.prepare('DELETE FROM roadmap_avaliacoes WHERE item_id = ?').run(i.id);
    const put = db.prepare(`INSERT INTO roadmap_avaliacoes (item_id, diretiva_id, nota, justificativa, sugestao) VALUES (?,?,?,?,?)
      ON CONFLICT (item_id, diretiva_id) DO UPDATE SET nota = excluded.nota, justificativa = excluded.justificativa, sugestao = excluded.sugestao, updated_at = CURRENT_TIMESTAMP`);
    for (const n of notas) {
      const d = Number(n.diretiva_id), nota = Number(n.nota);
      if (!valid.has(d)) { if (substituir) continue; throw bad(`diretiva ${n.diretiva_id} não existe. Diretivas do projeto: ${[...valid].join(', ')}`); }
      if (n.nota == null || n.nota === '' || !Number.isFinite(nota) || nota < 0 || nota > 10) throw bad(`diretiva ${d}: a nota vai de 0 a 10`);
      put.run(i.id, d, Math.round(nota * 10) / 10, text(n.justificativa, 1500, 'Justificativa'), text(n.sugestao, 1500, 'Sugestão'));
    }
    db.prepare('UPDATE roadmap_itens SET avaliado_hash = ?, avaliado_em = CURRENT_TIMESTAMP WHERE id = ?').run(notas.length ? (desatualizada ? '-' : hashOf(i)) : null, i.id);
  });
  return getItem(uid, i.id);
}

/* ---------- arquivos ---------- */
export function addFiles(uid, id, files) {
  const i = ownItem(uid, id);
  if (!files.length) throw bad('nenhum arquivo enviado');
  if (filesOf(i.id).length + files.length > LIMITS.arquivosPorBloco) throw bad(`No máximo ${LIMITS.arquivosPorBloco} arquivos por roadmap`);
  const ready = files.map(f => {   // valida tudo ANTES de gravar
    if (!f.buf.length) throw bad(`“${f.name}” está vazio`);
    const c = classify(f.name, f.buf, { video: true }), max = c.tipo === 'video' ? LIMITS.video : LIMITS.arquivo;   // vídeo tem limite maior
    if (f.buf.length > max) throw bad(`“${f.name}” passa de ${max / 1024 / 1024} MB`);
    return { ...f, ...c };
  });
  const written = [];
  try {
    tx(() => {
      for (const f of ready) {
        const ext = extOf(f.name), rel = path.posix.join(itemDir(i.id), crypto.randomBytes(12).toString('hex') + (ext ? '.' + ext : ''));
        fs.mkdirSync(path.dirname(absPath(rel)), { recursive: true });
        written.push(rel); fs.writeFileSync(absPath(rel), f.buf);
        db.prepare('INSERT INTO roadmap_arquivos (item_id, nome, caminho, mime, tipo, tamanho) VALUES (?,?,?,?,?,?)').run(i.id, safeName(f.name), rel, f.mime, f.tipo, f.buf.length);
      }
    });
  } catch (e) { written.forEach(rm); throw e; }
  return getItem(uid, i.id);
}
export const getFile = (uid, id, fid) => db.prepare('SELECT * FROM roadmap_arquivos WHERE id = ? AND item_id = ?').get(Number(fid), ownItem(uid, id, 'ver').id);
export function deleteFile(uid, id, fid) {
  const f = db.prepare('SELECT * FROM roadmap_arquivos WHERE id = ? AND item_id = ?').get(Number(fid), ownItem(uid, id).id); if (!f) throw missing();
  db.prepare('DELETE FROM roadmap_arquivos WHERE id = ?').run(f.id); rm(f.caminho);
  return getItem(uid, id);
}

/* ---------- links ---------- */
// id do vídeo em qualquer formato de URL do YouTube (watch, youtu.be, shorts, live, embed); null se não for um vídeo
export function youtubeId(u) {
  const host = u.hostname.replace(/^(www|m|music)\./, '');
  let id = null;
  if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') id = u.searchParams.get('v') || /^\/(?:shorts|live|embed|v)\/([^/]+)/.exec(u.pathname)?.[1];
  return /^[\w-]{11}$/.test(id || '') ? id : null;
}
export function addLink(uid, id, b) {
  const i = ownItem(uid, id);
  let raw = text(b.url, 2000, 'Link').trim(), u;
  if (!raw) throw bad('Informe o link');
  if (!/^[a-z][a-z0-9+.-]*:/i.test(raw)) raw = `https://${raw}`;
  try { u = new URL(raw); } catch { throw bad('Link inválido'); }
  if (!['http:', 'https:'].includes(u.protocol) || !u.hostname.includes('.')) throw bad('Link inválido: use um endereço http(s)');
  const vid = youtubeId(u);
  if (b.tipo === 'youtube' && !vid) throw bad('Não reconheci um vídeo do YouTube neste link');
  if (linksOf(i.id).length >= 50) throw bad('No máximo 50 links por roadmap');
  db.prepare('INSERT INTO roadmap_links (item_id, tipo, url, titulo, video_id) VALUES (?,?,?,?,?)').run(i.id, vid ? 'youtube' : 'link', u.href, text(b.titulo, 200, 'Título do link').trim(), vid);
  return getItem(uid, i.id);
}
export function deleteLink(uid, id, lid) {
  const i = ownItem(uid, id);
  if (!db.prepare('DELETE FROM roadmap_links WHERE id = ? AND item_id = ?').run(Number(lid), i.id).changes) throw missing();
  return getItem(uid, i.id);
}

/* ---------- exportar e importar um projeto ---------- */
// O arquivo leva tudo do projeto, menos o token da API (cada instalação tem a sua chave de criptografia). Nada usa ids: categorias vão
// pelo nome e as notas apontam a posição da diretiva. Importar sempre CRIA um projeto; nada do que já existe é alterado.
const FORMATO = 'mindmap-roadmap-projeto';
export function exportProject(uid, id) {
  const p = ownProject(uid, id), cats = new Map(listCategories(uid).map(c => [c.id, { nome: c.nome, cor: c.cor }])), diretivas = listDirectives(p.id);
  return {
    tipo: FORMATO, versao: 1,
    projeto: { nome: p.nome, descricao: p.descricao, categoria: cats.get(p.categoria_id) || null, model: p.model, effort: p.effort, prompt: p.prompt, design_prompt: p.design_prompt },
    diretivas: diretivas.map(({ id: _, ...d }) => d),
    itens: listItems(p.id).map(l => {
      const i = getItem(uid, l.id);
      return {
        ...Object.fromEntries(Object.keys(ITEM_TEXT).map(k => [k, i[k]])), data: i.data, categoria: cats.get(i.categoria_id) || null, desatualizada: i.desatualizada,
        avaliacoes: i.avaliacoes.map(({ diretiva_id, ...a }) => ({ diretiva: diretivas.findIndex(d => d.id === diretiva_id), ...a })),
        links: i.links.map(({ tipo, url, titulo }) => ({ tipo, url, titulo })),
        arquivos: filesOf(i.id).filter(f => fs.existsSync(absPath(f.caminho))).map(f => ({ nome: f.nome, mime: f.mime, dados: fs.readFileSync(absPath(f.caminho)).toString('base64') })),
      };
    }),
  };
}
export function importProject(uid, b) {
  if (b?.tipo !== FORMATO || !b.projeto || !Array.isArray(b.itens) || !Array.isArray(b.diretivas)) throw bad('Este arquivo não é um projeto do Roadmap. Use um arquivo gerado em “Exportar projeto”.');
  if (b.versao !== 1) throw bad('Este arquivo foi gerado por uma versão mais nova do sistema.');
  return tx(() => {   // tudo ou nada
    const categoria = c => {
      if (!c) return null;
      const nome = text(c.nome, 60, 'Categoria').trim();
      return listCategories(uid).find(x => x.nome.toLowerCase() === nome.toLowerCase())?.id ?? createCategory(uid, { ...c, nome }).id;
    };
    const { nome, descricao, prompt, design_prompt, model, effort } = b.projeto, livre = podeEscolherModelo(uid, userKeyEnc(uid));   // sem escolha: entra com o modelo padrão
    const p = createProject(uid, { nome, descricao, prompt, design_prompt, categoria_id: categoria(b.projeto.categoria), model: livre && validModel(model) ? model : undefined, effort: livre && validEffort(effort) ? effort : undefined });
    const ds = [];
    if (b.diretivas.length) {   // as do arquivo entram no lugar das padrão, uma a uma para saber o id de cada posição
      const padrao = listDirectives(p.id).map(d => d.id);
      for (const { grupo, nome: n, descricao: d, peso } of b.diretivas) {
        const antes = new Set(listDirectives(p.id).map(x => x.id)), lista = saveDirectives(uid, p.id, { salvar: [{ grupo, nome: n, descricao: d, peso }], remover: ds.length ? [] : padrao });
        ds.push(lista.find(x => !antes.has(x.id)).id);
      }
    }
    const itens = b.itens.map(x => {
      const i = createItem(uid, p.id, { ...Object.fromEntries(Object.keys(ITEM_TEXT).map(k => [k, x[k]])), data: x.data, categoria_id: categoria(x.categoria) });
      for (const l of x.links || []) addLink(uid, i.id, l);
      const notas = (x.avaliacoes || []).filter(a => ds[a.diretiva]).map(a => ({ ...a, diretiva_id: ds[a.diretiva] }));
      if (notas.length) saveEvaluation(uid, i.id, { notas, desatualizada: x.desatualizada });
      return i.id;
    });
    return { id: p.id, nome: p.nome, itens };
  });
}

/* ---------- compartilhamento (só o dono) ---------- */
export const projectForInvite = (uid, id) => ownProject(uid, id);
export function shareInfo(uid, id) {
  const p = ownProject(uid, id);
  return {
    uuid: p.uuid, visibilidade: p.visibilidade,
    membros: db.prepare('SELECT u.id AS user_id, u.nome, u.sobrenome, u.email, m.papel FROM roadmap_membros m JOIN users u ON u.id = m.user_id WHERE m.projeto_id = ? ORDER BY m.created_at').all(p.id),
    convites: db.prepare("SELECT id, email, expires_at FROM roadmap_convites WHERE projeto_id = ? AND status = 'pendente' ORDER BY id DESC").all(p.id)
      .map(c => ({ ...c, expirado: c.expires_at < Math.floor(Date.now() / 1000) })),
  };
}
// { visibilidade } · { membro: userId, papel: 'leitor' | 'editor' }
export function updateShare(uid, id, b) {
  const p = ownProject(uid, id);
  if (b.membro) {
    if (!['leitor', 'editor'].includes(b.papel)) throw bad('papel inválido');
    db.prepare('UPDATE roadmap_membros SET papel = ? WHERE projeto_id = ? AND user_id = ?').run(b.papel, p.id, Number(b.membro));
  } else {
    if (!VISIBILIDADES.includes(b.visibilidade)) throw bad('visibilidade inválida');
    db.prepare('UPDATE roadmap_projetos SET visibilidade = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(b.visibilidade, p.id);
  }
  return shareInfo(uid, p.id);
}
// { membro: userId } tira a pessoa do projeto · { convite: id } revoga o convite pendente
export function removeShare(uid, id, b) {
  const p = ownProject(uid, id);
  if (b.membro) db.prepare('DELETE FROM roadmap_membros WHERE projeto_id = ? AND user_id = ?').run(p.id, Number(b.membro));
  if (b.convite) db.prepare("DELETE FROM roadmap_convites WHERE projeto_id = ? AND id = ? AND status = 'pendente'").run(p.id, Number(b.convite));
  return shareInfo(uid, p.id);
}

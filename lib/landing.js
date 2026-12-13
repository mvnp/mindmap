// Landing pages: banco, regras de acesso e arquivos. Cada página é de um usuário, e só ele a edita.
// A página é guardada em seções (landing_secoes) + um CSS; o HTML final é montado em lib/landing-render.js.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { db, tx } from './db.js';
import { AuthError, hashPassword, verifyPassword } from './auth.js';
import { LIMITS, absPath, classify, extOf, rm, safeName } from './conteudo.js';
import { MODELS, EFFORTS, MODELO_PADRAO, EFFORT_PADRAO, podeEscolherModelo, escolhaDeModelo, validModel, validEffort, sealKey, clientWith, userKeyEnc, chaveDoSistema } from './ai.js';
import { ferramentasDaConta } from './acessos.js';
import { BRIEFING, GRUPOS, MAX_BRIEFING, briefingTexto, SECOES, VSL_PADRAO, VSL_PRONTA, linkCta, MAX_CSS, MAX_PROMPT, MAX_SECAO, MAX_SECOES, REQUISITOS_PADRAO, SITUACOES, ancoras, arrumarHashtags, marcadores, slugDe, tipoSecao, videoDe } from './landing-core.js';

db.exec(`
CREATE TABLE IF NOT EXISTS landing_config (          -- a IA da ferramenta, uma por usuário; vale para todas as páginas dele
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  api_key_enc TEXT,                                  -- nula = usa a do assistente dele e, sem ela, a do sistema (a do master)
  api_key_hint TEXT,
  model TEXT NOT NULL DEFAULT 'claude-haiku-5-5',
  effort TEXT NOT NULL DEFAULT 'medium',
  prompt TEXT NOT NULL DEFAULT '',
  design_prompt TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS landing_paginas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  descricao TEXT NOT NULL DEFAULT '',
  resumo TEXT NOT NULL DEFAULT '',
  hashtags TEXT NOT NULL DEFAULT '',
  slug TEXT NOT NULL UNIQUE,
  dominio TEXT UNIQUE,                               -- domínio próprio, sem www; nulo = só /landingpage/<slug>
  situacao TEXT NOT NULL DEFAULT 'rascunho' CHECK (situacao IN ('rascunho', 'privada', 'publica')),
  senha_hash TEXT,
  prompt TEXT NOT NULL DEFAULT '',
  design_prompt TEXT NOT NULL DEFAULT '',
  css TEXT NOT NULL DEFAULT '',
  anotacoes TEXT NOT NULL DEFAULT '',
  video TEXT NOT NULL DEFAULT '',                    -- link do YouTube que toca em <div data-lp-video> (seção VSL)
  vsl TEXT NOT NULL DEFAULT '',                      -- JSON com as opções do vídeo (VSL_PADRAO, em lib/landing-core.js); vazio = padrão
  briefing TEXT NOT NULL DEFAULT '',                 -- JSON { campo: texto } com os campos de BRIEFING (lib/landing-core.js)
  avaliado_hash TEXT,                                -- impressão do que foi avaliado: se a página mudou, a nota está desatualizada
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_landing_paginas_u ON landing_paginas(user_id);
CREATE TABLE IF NOT EXISTS landing_secoes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pagina_id INTEGER NOT NULL REFERENCES landing_paginas(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL DEFAULT '',                     -- id de SECOES (lib/landing-core.js); vazio = criada à mão
  nome TEXT NOT NULL,
  html TEXT NOT NULL DEFAULT '',
  ordem INTEGER NOT NULL DEFAULT 0,
  ativo INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_landing_secoes_p ON landing_secoes(pagina_id);
CREATE TABLE IF NOT EXISTS landing_arquivos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pagina_id INTEGER NOT NULL REFERENCES landing_paginas(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  caminho TEXT NOT NULL,
  mime TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('texto', 'imagem', 'pdf')),
  tamanho INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_landing_arquivos_p ON landing_arquivos(pagina_id);
CREATE TABLE IF NOT EXISTS landing_requisitos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pagina_id INTEGER NOT NULL REFERENCES landing_paginas(id) ON DELETE CASCADE,
  grupo TEXT NOT NULL,
  nome TEXT NOT NULL,
  descricao TEXT NOT NULL DEFAULT '',
  peso INTEGER NOT NULL DEFAULT 3 CHECK (peso BETWEEN 1 AND 5)
);
CREATE INDEX IF NOT EXISTS idx_landing_requisitos_p ON landing_requisitos(pagina_id);
CREATE TABLE IF NOT EXISTS landing_avaliacoes (
  requisito_id INTEGER PRIMARY KEY REFERENCES landing_requisitos(id) ON DELETE CASCADE,
  nota REAL NOT NULL CHECK (nota BETWEEN 0 AND 10),
  justificativa TEXT NOT NULL DEFAULT '',
  sugestao TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS landing_versoes (          -- cópia de antes de cada pedido à IA ou edição manual: { css, secoes, avaliacoes, hash }
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pagina_id INTEGER NOT NULL REFERENCES landing_paginas(id) ON DELETE CASCADE,
  rotulo TEXT NOT NULL DEFAULT '',
  dados TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_landing_versoes_p ON landing_versoes(pagina_id);
CREATE TABLE IF NOT EXISTS landing_contatos (         -- o que os visitantes enviaram nos formulários (lib/landing-contatos.js)
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pagina_id INTEGER NOT NULL REFERENCES landing_paginas(id) ON DELETE CASCADE,
  nome TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  telefone TEXT NOT NULL DEFAULT '',
  dados TEXT NOT NULL DEFAULT '{}',                   -- os demais campos do formulário
  lido INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_landing_contatos_p ON landing_contatos(pagina_id);`);
if (!db.prepare('PRAGMA table_info(landing_paginas)').all().some(c => c.name === 'video')) db.exec("ALTER TABLE landing_paginas ADD COLUMN video TEXT NOT NULL DEFAULT ''");
if (!db.prepare('PRAGMA table_info(landing_paginas)').all().some(c => c.name === 'vsl')) { db.exec("ALTER TABLE landing_paginas ADD COLUMN vsl TEXT NOT NULL DEFAULT ''"); db.exec("UPDATE landing_secoes SET nome = 'CTAVSL' WHERE tipo = 'vsl' AND nome LIKE 'VSL%'"); }
if (!db.prepare('PRAGMA table_info(landing_paginas)').all().some(c => c.name === 'briefing')) db.exec("ALTER TABLE landing_paginas ADD COLUMN briefing TEXT NOT NULL DEFAULT ''");

// páginas de antes da HVLS (vsl vazio: as novas já nascem com as opções gravadas): o vídeo vai para a direita da headline, e a seção solta que havia embaixo, se ainda for a padrão, é ocultada
for (const { id } of db.prepare("SELECT p.id FROM landing_paginas p WHERE p.vsl = '' AND p.video <> '' AND EXISTS (SELECT 1 FROM landing_secoes s WHERE s.pagina_id = p.id AND s.tipo = 'headline' AND s.ativo = 1 AND s.html <> '')").all())
  tx(() => { db.prepare('UPDATE landing_paginas SET vsl = ? WHERE id = ?').run(JSON.stringify({ ...VSL_PADRAO, hvsl: true }), id); db.prepare("UPDATE landing_secoes SET ativo = 0 WHERE pagina_id = ? AND tipo = 'vsl' AND html = ''").run(id); });

const MAX_VERSOES = 30;
const bad = msg => new AuthError(400, msg);
const missing = () => new AuthError(404, 'não encontrado');
const text = (v, max, nome) => { const t = String(v ?? ''); if (t.length > max) throw bad(`${nome}: o limite é de ${max} caracteres (veio com ${t.length})`); return t; };
const set = (tabela, id, f, extra = '') => { const k = Object.keys(f); if (k.length) db.prepare(`UPDATE ${tabela} SET ${k.map(c => `${c} = ?`).join(', ')}${extra} WHERE id = ?`).run(...k.map(c => f[c]), id); };
const tocar = id => db.prepare('UPDATE landing_paginas SET updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(id);

/* ---------- acesso ---------- */
export const ownPage = (uid, id) => { const p = db.prepare('SELECT * FROM landing_paginas WHERE id = ? AND user_id = ?').get(Number(id), uid); if (!p) throw missing(); return p; };
const ownSection = (p, sid) => { const s = db.prepare('SELECT * FROM landing_secoes WHERE id = ? AND pagina_id = ?').get(Number(sid), p.id); if (!s) throw missing(); return s; };
const semWww = h => h.replace(/^www\./, '');
// página do endereço público: pelo slug ou, com "~", pelo domínio próprio (ver proxy.js). Conta bloqueada ou sem a ferramenta tira a página do ar
export function paginaDoEndereco(chave) {
  const dominio = chave.startsWith('~');
  const p = db.prepare(`SELECT p.*, u.bloqueado, u.master, u.ferramentas FROM landing_paginas p JOIN users u ON u.id = p.user_id WHERE p.${dominio ? 'dominio' : 'slug'} = ?`).get(dominio ? semWww(chave.slice(1)) : chave);
  return p && !p.bloqueado && ferramentasDaConta({ ...p, id: p.user_id }).includes('landing') ? p : null;
}

// o cookie de quem acertou a senha: assinado, só desta página, e deixa de valer quando a senha muda
function segredo() {
  const ler = () => db.prepare("SELECT secret_value FROM app_secrets WHERE name = 'landing'").get()?.secret_value;
  if (!ler()) db.prepare("INSERT OR IGNORE INTO app_secrets (name, secret_value) VALUES ('landing', ?)").run(crypto.randomBytes(32).toString('hex'));
  return ler();
}
export const cookieDe = p => [`lp_${p.id}`, crypto.createHmac('sha256', segredo()).update(`${p.id}:${p.senha_hash}`).digest('hex')];
export const senhaCerta = (p, senha) => verifyPassword(String(senha ?? '').slice(0, 128), p.senha_hash);

/* ---------- IA: chave, modelo e prompts ---------- */
const configDe = uid => db.prepare('SELECT * FROM landing_config WHERE user_id = ?').get(uid);
// chave própria da ferramenta → a do assistente da pessoa → a do sistema
const chaveDe = (uid, c) => c?.api_key_enc || userKeyEnc(uid) || chaveDoSistema();
// com chave emprestada vale sempre o modelo padrão, mesmo que haja outro salvo de quando a pessoa tinha a própria
const modeloDe = (uid, c, enc) => (c && podeEscolherModelo(uid, enc) ? { model: c.model, effort: c.effort } : { model: MODELO_PADRAO, effort: EFFORT_PADRAO });

export function publicConfig(uid) {
  const c = configDe(uid), enc = chaveDe(uid, c);
  return {
    temChavePropria: !!c?.api_key_enc, dicaChave: c?.api_key_hint || null, temChave: !!enc, origem: c?.api_key_enc ? 'ferramenta' : userKeyEnc(uid) ? 'assistente' : enc ? 'sistema' : null,
    ...modeloDe(uid, c, enc), podeModelo: podeEscolherModelo(uid, enc), prompt: c?.prompt || '', design_prompt: c?.design_prompt || '',
    models: MODELS, efforts: EFFORTS, maxPrompt: MAX_PROMPT,
  };
}
export function saveConfig(uid, b) {
  const c = configDe(uid), enc = chaveDe(uid, c), antes = { ...modeloDe(uid, c, enc), enc };
  const f = { api_key_enc: c?.api_key_enc ?? null, api_key_hint: c?.api_key_hint ?? null, prompt: text(b.prompt ?? c?.prompt, MAX_PROMPT, 'Prompt'), design_prompt: text(b.design_prompt ?? c?.design_prompt, MAX_PROMPT, 'Design prompt') };
  const key = typeof b.apiKey === 'string' ? b.apiKey.trim() : '';
  if (b.removerChave) f.api_key_enc = f.api_key_hint = null;
  else if (key) { const s = sealKey(key); f.api_key_enc = s.enc; f.api_key_hint = s.hint; }
  const model = b.model ?? antes.model, effort = b.effort ?? antes.effort;
  if (!validModel(model)) throw bad('Modelo inválido');
  if (!validEffort(effort)) throw bad('Nível de raciocínio inválido');
  Object.assign(f, escolhaDeModelo(uid, antes, { model, effort, enc: chaveDe(uid, f) }));
  const k = Object.keys(f);
  db.prepare(`INSERT INTO landing_config (user_id, ${k.join(', ')}) VALUES (?, ${k.map(() => '?').join(', ')}) ON CONFLICT (user_id) DO UPDATE SET ${k.map(x => `${x} = excluded.${x}`).join(', ')}, updated_at = CURRENT_TIMESTAMP`).run(uid, ...k.map(x => f[x]));
  return publicConfig(uid);
}
// cliente da Anthropic para a ferramenta; com a página, os prompts dela vão junto dos gerais
export function clienteDe(uid, pagina) {
  const p = pagina == null ? null : ownPage(uid, pagina), c = configDe(uid), enc = chaveDe(uid, c);
  if (!enc) throw bad('Cadastre a chave da API em “⚙ Configurar IA”.');
  return { client: clientWith(enc), settings: { ...modeloDe(uid, c, enc), prompt: { geral: c?.prompt, pagina: p?.prompt, design: c?.design_prompt, designPagina: p?.design_prompt, briefing: p && briefingTexto(briefingDe(p)) } } };
}

/* ---------- leitura ---------- */
export const vslDe = p => ({ ...VSL_PADRAO, ...(p.vsl && JSON.parse(p.vsl)) });
const briefingDe = p => (p.briefing ? JSON.parse(p.briefing) : {});
export const secoesDe = pid => db.prepare('SELECT id, tipo, nome, html, ordem, ativo FROM landing_secoes WHERE pagina_id = ? ORDER BY ordem, id').all(pid).map(s => ({ ...s, html: s.html || (s.tipo === 'vsl' ? VSL_PRONTA : ''), ativo: !!s.ativo }));
const arquivosDe = pid => db.prepare('SELECT id, nome, mime, tipo, tamanho FROM landing_arquivos WHERE pagina_id = ? ORDER BY id').all(pid);
const requisitosDe = pid => db.prepare('SELECT id, grupo, nome, descricao, peso FROM landing_requisitos WHERE pagina_id = ? ORDER BY peso DESC, id').all(pid);
const avaliacoesDe = pid => db.prepare('SELECT a.requisito_id, a.nota, a.justificativa, a.sugestao FROM landing_avaliacoes a JOIN landing_requisitos r ON r.id = a.requisito_id WHERE r.pagina_id = ?').all(pid);
// nota geral = média dos requisitos avaliados, ponderada pelo peso
const CONTAS = `(SELECT ROUND(SUM(a.nota * r.peso) / SUM(r.peso), 1) FROM landing_avaliacoes a JOIN landing_requisitos r ON r.id = a.requisito_id WHERE r.pagina_id = p.id) AS nota,
  (SELECT COUNT(*) FROM landing_contatos c WHERE c.pagina_id = p.id AND c.lido = 0) AS novos, (SELECT COUNT(*) FROM landing_contatos c WHERE c.pagina_id = p.id) AS contatos`;
const hashOf = (p, secoes = secoesDe(p.id)) => crypto.createHash('sha256').update(JSON.stringify([p.titulo, p.descricao, p.css, secoes.filter(s => s.ativo).map(s => s.html), ...(p.video ? [p.video] : []), ...(p.vsl ? [p.vsl] : [])])).digest('hex').slice(0, 24);

export const listPages = uid => db.prepare(`SELECT p.id, p.titulo, p.descricao, p.hashtags, p.slug, p.situacao, p.updated_at, ${CONTAS} FROM landing_paginas p WHERE p.user_id = ? ORDER BY p.id DESC`).all(uid);
export const overview = uid => ({ paginas: listPages(uid), config: publicConfig(uid) });

export function getPage(uid, id) {
  const p = ownPage(uid, id), { senha_hash, avaliado_hash, user_id, ...rest } = p, secoes = secoesDe(p.id), anc = ancoras(secoes);
  return {
    ...rest, briefing: briefingDe(p), vsl: vslDe(p), ...db.prepare(`SELECT ${CONTAS} FROM landing_paginas p WHERE p.id = ?`).get(p.id), temSenha: !!senha_hash, desatualizada: !!avaliado_hash && avaliado_hash !== hashOf(p, secoes),
    secoes: secoes.map(s => ({ ...s, ancora: anc.get(s.id) })), requisitos: requisitosDe(p.id), avaliacoes: avaliacoesDe(p.id), arquivos: arquivosDe(p.id), marcadores: marcadores(secoes, p.video, vslDe(p)),
  };
}

/* ---------- páginas ---------- */
const CAMPOS = { titulo: [160, 'Título'], descricao: [2000, 'Descrição'], resumo: [10000, 'Informações extras'], prompt: [MAX_PROMPT, 'Prompt'], design_prompt: [MAX_PROMPT, 'Design prompt'], css: [MAX_CSS, 'Estilo'], anotacoes: [50000, 'Anotações'] };
// aceita "https://www.exemplo.com/" e guarda "exemplo.com"; vazio = sem domínio
function dominioDe(v) {
  const t = String(v ?? '').trim().toLowerCase(); if (!t) return null;
  const h = semWww(t.replace(/^https?:\/\//, '').replace(/[/?#].*$/, ''));
  if (h.length > 253 || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/.test(h)) throw bad('Domínio inválido: use algo como minhamarca.com.br');
  let sistema = null; try { sistema = semWww(new URL(process.env.APP_URL).hostname); } catch {}
  if (h === sistema) throw bad('Este é o domínio do próprio sistema. Use um domínio seu.');
  return h;
}
function campos(b) {
  const f = {};
  for (const [k, [max, nome]] of Object.entries(CAMPOS)) if (b[k] !== undefined) f[k] = text(b[k], max, nome);
  if (f.titulo !== undefined) { f.titulo = f.titulo.trim(); if (!f.titulo) throw bad('Informe o título da página'); }
  if (b.hashtags !== undefined) f.hashtags = arrumarHashtags(b.hashtags);
  if (b.dominio !== undefined) f.dominio = dominioDe(b.dominio);
  if (b.briefing !== undefined) {
    if (!b.briefing || typeof b.briefing !== 'object') throw bad('briefing inválido');
    const l = BRIEFING.map(([k, nome]) => [k, text(b.briefing[k], MAX_BRIEFING, nome).trim()]).filter(([, v]) => v); f.briefing = l.length ? JSON.stringify(Object.fromEntries(l)) : '';
  }
  if (b.vsl !== undefined) {
    if (!b.vsl || typeof b.vsl !== 'object') throw bad('opções do vídeo inválidas');
    const v = { ...VSL_PADRAO, ...Object.fromEntries(Object.keys(VSL_PADRAO).filter(k => b.vsl[k] !== undefined).map(k => [k, b.vsl[k]])) };
    for (const k of ['hvsl', 'barra', 'botao']) v[k] = !!v[k];
    v.texto = text(v.texto, 80, 'Texto do botão').trim(); if (v.botao && !v.texto) throw bad('Informe o texto do botão da CTAVSL');
    v.link = linkCta(text(v.link, 1000, 'Link do botão')); if (v.link === null) throw bad('Link do botão: use um endereço https://, um link do WhatsApp ou uma seção da página, como #formulario');
    for (const k of ['cor', 'cor_texto']) if (!/^#[0-9a-f]{6}$/i.test(v[k])) throw bad('Cor inválida: use algo como #e0182d');
    if (!['ja', 'fim'].includes(v.quando)) throw bad('Informe quando o botão ativa');
    f.vsl = JSON.stringify(v);
  }
  if (b.video !== undefined) { const t = text(b.video, 500, 'Vídeo').trim(), v = videoDe(t); if (t && !v) throw bad('Vídeo: cole o link de um vídeo do YouTube, como https://youtu.be/…'); f.video = v?.link || ''; }
  return f;
}
// vazio: a partir do título, com número se já existir. Escolhido pela pessoa: avisa se está em uso, em vez de trocar por conta própria
function slugLivre(escolhido, titulo, menos = 0) {
  const usado = s => !!db.prepare('SELECT 1 FROM landing_paginas WHERE slug = ? AND id <> ?').get(s, menos), pedido = String(escolhido ?? '').trim();
  if (pedido) {
    const s = slugDe(pedido); if (!s) throw bad('Endereço inválido: use letras, números e hífens');
    if (usado(s)) throw new AuthError(409, `O endereço “${s}” já está em uso. Escolha outro.`);
    return s;
  }
  const base = slugDe(titulo) || 'pagina'; let s = base;
  for (let n = 2; usado(s); n++) s = `${base}-${n}`;
  return s;
}
const unico = fn => { try { return fn(); } catch (e) { if (/UNIQUE.*dominio/.test(e.message)) throw new AuthError(409, 'Este domínio já está em uso em outra página'); throw e; } };

// lista marcada no cadastro: [{ id }], [{ tipo }] ou [{ nome }]. O que existe e não veio fica oculto (o conteúdo não se perde); o que faltava é criado
function marcarSecoes(pid, lista) {
  if (!Array.isArray(lista) || lista.some(x => !x || typeof x !== 'object')) throw bad('seções inválidas');
  const atuais = secoesDe(pid), ficam = new Set(), entrou = new Set(), mostrar = db.prepare('UPDATE landing_secoes SET ativo = ? WHERE id = ?');
  for (const x of lista) {
    const ja = atuais.find(s => !ficam.has(s.id) && (x.id ? s.id === Number(x.id) : x.tipo && s.tipo === x.tipo));
    if (ja) { ficam.add(ja.id); if (!ja.ativo) { mostrar.run(1, ja.id); entrou.add(ja.tipo); } } else { novaSecao(pid, { tipo: x.tipo, nome: x.nome }); entrou.add(x.tipo); }
  }
  for (const s of atuais) if (s.ativo && !ficam.has(s.id)) mostrar.run(0, s.id);
  // o vídeo entra logo abaixo da headline (sem ela, no topo). Só quando uma das duas acabou de ser marcada: depois, a ordem é a que a pessoa deixar
  if (entrou.has('vsl') || entrou.has('headline')) {
    const l = secoesDe(pid), v = l.find(s => s.tipo === 'vsl' && s.ativo), resto = l.filter(s => s !== v), up = db.prepare('UPDATE landing_secoes SET ordem = ? WHERE id = ?');
    if (v) { resto.splice(resto.findIndex(s => s.tipo === 'headline' && s.ativo) + 1, 0, v); resto.forEach((s, k) => up.run(k + 1, s.id)); }
  }
}

export function createPage(uid, b) {
  const f = campos({ ...b, titulo: b.titulo ?? '', vsl: b.vsl ?? VSL_PADRAO, css: undefined });
  return tx(() => {
    f.slug = slugLivre(b.slug, f.titulo);
    const k = ['user_id', ...Object.keys(f)];
    const id = Number(unico(() => db.prepare(`INSERT INTO landing_paginas (${k.join(', ')}) VALUES (${k.map(() => '?').join(', ')})`).run(uid, ...Object.values(f))).lastInsertRowid);
    const ins = db.prepare('INSERT INTO landing_requisitos (pagina_id, grupo, nome, peso, descricao) VALUES (?,?,?,?,?)');
    for (const r of REQUISITOS_PADRAO) ins.run(id, ...r);
    marcarSecoes(id, b.secoes ?? []);
    return getPage(uid, id);
  });
}
// só o que foi enviado muda. A página nasce rascunho; publicar é sempre um ato do dono
export function updatePage(uid, id, b) {
  const p = ownPage(uid, id), f = campos(b);
  return tx(() => {
    if (b.slug !== undefined && slugDe(b.slug) !== p.slug) f.slug = slugLivre(b.slug, f.titulo ?? p.titulo, p.id);
    if (b.secoes !== undefined) marcarSecoes(p.id, b.secoes);
    const senha = String(b.senha ?? '').trim();
    if (senha) { if (senha.length < 6 || senha.length > 128) throw bad('A senha da página precisa ter de 6 a 128 caracteres'); f.senha_hash = hashPassword(senha); }
    if (b.situacao !== undefined) {
      if (!Object.hasOwn(SITUACOES, b.situacao)) throw bad('Situação inválida');
      f.situacao = b.situacao;
      if (f.situacao === 'privada' && !f.senha_hash && !p.senha_hash) throw bad('Informe a senha que abre a página privada');
      if (f.situacao !== 'rascunho' && f.situacao !== p.situacao && !secoesDe(p.id).some(s => s.ativo && s.html)) throw bad('A página ainda está vazia. Gere o conteúdo com a IA antes de publicar.');
    }
    unico(() => set('landing_paginas', p.id, f, ', updated_at = CURRENT_TIMESTAMP'));
    return getPage(uid, p.id);
  });
}
const pasta = id => path.posix.join('landing', String(id));
export const removePageFiles = id => { try { fs.rmSync(absPath(pasta(id)), { recursive: true, force: true }); } catch {} };
export function deletePage(uid, id) { const p = ownPage(uid, id); db.prepare('DELETE FROM landing_paginas WHERE id = ?').run(p.id); removePageFiles(p.id); }

/* ---------- seções ---------- */
// O que impede o HTML de executar código é o CSP da resposta (lib/landing-render.js). Aqui sai só o que não teria efeito ou mudaria a página inteira
const limpar = h => h.replace(/<script\b[\s\S]*?(?:<\/script\s*>|$)/gi, '').replace(/<\/?(?:script|meta|base|link|html|head|body|title)\b[^>]*>/gi, '').replace(/<!doctype[^>]*>/gi, '').trim();
function novaSecao(pid, { tipo, nome, html = '' }) {
  const n = db.prepare('SELECT COUNT(*) AS n, COALESCE(MAX(ordem), 0) + 1 AS ordem FROM landing_secoes WHERE pagina_id = ?').get(pid);
  if (n.n >= MAX_SECOES) throw bad(`No máximo ${MAX_SECOES} seções por página`);
  // criada pelo nome de uma seção do sistema (a IA faz isso): assume o lugar dela, para não aparecer repetida no cadastro
  const igual = !tipo && SECOES.find(s => slugDe(s.nome) === slugDe(nome)), livre = igual && !db.prepare('SELECT 1 FROM landing_secoes WHERE pagina_id = ? AND tipo = ?').get(pid, igual.id);
  const t = tipoSecao(tipo) ? tipo : livre ? igual.id : '', rotulo = text(nome || tipoSecao(t)?.nome, 80, 'Nome da seção').trim(); if (!rotulo) throw bad('Informe o nome da seção');
  return Number(db.prepare('INSERT INTO landing_secoes (pagina_id, tipo, nome, html, ordem) VALUES (?,?,?,?,?)').run(pid, t, rotulo, limpar(text(html, MAX_SECAO, 'HTML da seção')), n.ordem).lastInsertRowid);
}
export function addSection(uid, id, b) { const p = ownPage(uid, id), nova = novaSecao(p.id, b); tocar(p.id); return { ...getPage(uid, p.id), nova }; }
export function updateSection(uid, id, sid, b) {
  const p = ownPage(uid, id), s = ownSection(p, sid), f = {};
  if (b.nome !== undefined) { f.nome = text(b.nome, 80, 'Nome da seção').trim(); if (!f.nome) throw bad('Informe o nome da seção'); }
  if (b.html !== undefined) f.html = limpar(text(b.html, MAX_SECAO, 'HTML da seção'));
  if (b.ativo !== undefined) f.ativo = b.ativo ? 1 : 0;
  set('landing_secoes', s.id, f); tocar(p.id);
  return getPage(uid, p.id);
}
export function deleteSection(uid, id, sid) { const p = ownPage(uid, id), s = ownSection(p, sid); db.prepare('DELETE FROM landing_secoes WHERE id = ?').run(s.id); tocar(p.id); return getPage(uid, p.id); }
// ids na ordem nova; os que não vieram ficam no fim, na ordem em que estavam
export function reorderSections(uid, id, ids) {
  const p = ownPage(uid, id), cur = secoesDe(p.id).map(s => s.id), want = [...new Set((Array.isArray(ids) ? ids : []).map(Number))];
  if (!want.length || want.some(x => !cur.includes(x))) throw bad('ordem inválida: há seções que não existem nesta página');
  const up = db.prepare('UPDATE landing_secoes SET ordem = ? WHERE id = ?');
  tx(() => { [...want, ...cur.filter(x => !want.includes(x))].forEach((x, k) => up.run(k + 1, x)); tocar(p.id); });
  return getPage(uid, p.id);
}

/* ---------- versões ---------- */
export const listVersions = (uid, id) => db.prepare('SELECT id, rotulo, created_at FROM landing_versoes WHERE pagina_id = ? ORDER BY id DESC').all(ownPage(uid, id).id);
// guarda como a página está agora. Igual à última versão: devolve a que já existe
export function saveVersion(uid, id, rotulo) {
  const p = ownPage(uid, id), dados = JSON.stringify({ css: p.css, secoes: secoesDe(p.id), avaliacoes: avaliacoesDe(p.id), hash: p.avaliado_hash });
  const ult = db.prepare('SELECT id, dados FROM landing_versoes WHERE pagina_id = ? ORDER BY id DESC LIMIT 1').get(p.id);
  if (ult?.dados === dados) return { id: ult.id };
  return tx(() => {
    const vid = Number(db.prepare('INSERT INTO landing_versoes (pagina_id, rotulo, dados) VALUES (?,?,?)').run(p.id, String(rotulo || '').slice(0, 160), dados).lastInsertRowid);
    db.prepare('DELETE FROM landing_versoes WHERE pagina_id = ? AND id NOT IN (SELECT id FROM landing_versoes WHERE pagina_id = ? ORDER BY id DESC LIMIT ?)').run(p.id, p.id, MAX_VERSOES);
    return { id: vid };
  });
}
export function restoreVersion(uid, id, vid) {
  const p = ownPage(uid, id), v = db.prepare('SELECT dados FROM landing_versoes WHERE id = ? AND pagina_id = ?').get(Number(vid), p.id); if (!v) throw missing();
  const d = JSON.parse(v.dados);
  saveVersion(uid, p.id, 'Antes de restaurar');   // dá para voltar atrás também da restauração
  return tx(() => {
    db.prepare('DELETE FROM landing_secoes WHERE pagina_id = ?').run(p.id);
    const ins = db.prepare('INSERT INTO landing_secoes (id, pagina_id, tipo, nome, html, ordem, ativo) VALUES (?,?,?,?,?,?,?)');
    for (const s of d.secoes) ins.run(s.id, p.id, s.tipo, s.nome, s.html, s.ordem, s.ativo ? 1 : 0);   // com o mesmo id: a conversa com a IA continua valendo
    const validos = new Set(requisitosDe(p.id).map(r => r.id));
    gravarNotas(p.id, d.avaliacoes.filter(a => validos.has(a.requisito_id)), true);
    set('landing_paginas', p.id, { css: d.css, avaliado_hash: d.hash }, ', updated_at = CURRENT_TIMESTAMP');
    return getPage(uid, p.id);
  });
}

/* ---------- requisitos e notas ---------- */
// b: { salvar: [{ id?, grupo, nome, descricao, peso }], remover: [id] } · com id altera, sem id cria
export function saveRequirements(uid, id, b) {
  const p = ownPage(uid, id);
  return tx(() => {
    const cur = new Map(requisitosDe(p.id).map(r => [r.id, r]));
    for (const x of (Array.isArray(b.remover) ? b.remover : []).map(Number)) { if (!cur.delete(x)) throw bad(`o requisito ${x} não existe nesta página`); db.prepare('DELETE FROM landing_requisitos WHERE id = ?').run(x); }
    for (const raw of Array.isArray(b.salvar) ? b.salvar : []) {
      const old = raw.id != null ? cur.get(Number(raw.id)) : null; if (raw.id != null && !old) throw bad(`o requisito ${raw.id} não existe nesta página`);
      const r = { grupo: 'oferta', peso: 3, descricao: '', ...old, ...raw }, nome = text(r.nome, 80, 'Nome do requisito').trim(), desc = text(r.descricao, 500, 'Descrição do requisito').trim(), peso = Number(r.peso);
      if (!nome) throw bad('Todo requisito precisa de um nome');
      if (!Object.hasOwn(GRUPOS, r.grupo)) throw bad(`grupo inválido: use ${Object.keys(GRUPOS).join(', ')}`);
      if (!Number.isInteger(peso) || peso < 1 || peso > 5) throw bad('o peso vai de 1 a 5');
      if (old) {
        db.prepare('UPDATE landing_requisitos SET grupo = ?, nome = ?, descricao = ?, peso = ? WHERE id = ?').run(r.grupo, nome, desc, peso, old.id);
        if (nome !== old.nome || desc !== old.descricao) db.prepare('DELETE FROM landing_avaliacoes WHERE requisito_id = ?').run(old.id);   // mudou o critério: a nota antiga não vale
      } else db.prepare('INSERT INTO landing_requisitos (pagina_id, grupo, nome, descricao, peso) VALUES (?,?,?,?,?)').run(p.id, r.grupo, nome, desc, peso);
    }
    const n = requisitosDe(p.id).length;
    if (!n) throw bad('A página precisa de ao menos um requisito');
    if (n > 40) throw bad('No máximo 40 requisitos por página');
    return getPage(uid, p.id);
  });
}
function gravarNotas(pid, notas, substituir) {
  const validos = new Set(requisitosDe(pid).map(r => r.id));
  if (substituir) db.prepare('DELETE FROM landing_avaliacoes WHERE requisito_id IN (SELECT id FROM landing_requisitos WHERE pagina_id = ?)').run(pid);
  const put = db.prepare(`INSERT INTO landing_avaliacoes (requisito_id, nota, justificativa, sugestao) VALUES (?,?,?,?)
    ON CONFLICT (requisito_id) DO UPDATE SET nota = excluded.nota, justificativa = excluded.justificativa, sugestao = excluded.sugestao, updated_at = CURRENT_TIMESTAMP`);
  for (const n of notas) {
    const r = Number(n.requisito_id), nota = Number(n.nota);
    if (!validos.has(r)) throw bad(`o requisito ${n.requisito_id} não existe. Requisitos da página: ${[...validos].join(', ')}`);
    if (n.nota == null || n.nota === '' || !Number.isFinite(nota) || nota < 0 || nota > 10) throw bad(`requisito ${r}: a nota vai de 0 a 10`);
    put.run(r, Math.round(nota * 10) / 10, text(n.justificativa, 1500, 'Justificativa'), text(n.sugestao, 1500, 'Sugestão'));
  }
}
export function saveEvaluation(uid, id, b) {
  const p = ownPage(uid, id); if (!Array.isArray(b.notas) || !b.notas.length) throw bad('informe as notas');
  tx(() => { gravarNotas(p.id, b.notas); db.prepare('UPDATE landing_paginas SET avaliado_hash = ? WHERE id = ?').run(hashOf(p), p.id); });
  return getPage(uid, p.id);
}

/* ---------- arquivos ---------- */
export function addFiles(uid, id, files) {
  const p = ownPage(uid, id);
  if (!files.length) throw bad('nenhum arquivo enviado');
  if (arquivosDe(p.id).length + files.length > LIMITS.arquivosPorBloco) throw bad(`No máximo ${LIMITS.arquivosPorBloco} arquivos por página`);
  const ready = files.map(f => {   // valida tudo ANTES de gravar
    if (f.buf.length > LIMITS.arquivo) throw bad(`“${f.name}” passa de ${LIMITS.arquivo / 1024 / 1024} MB`);
    if (!f.buf.length) throw bad(`“${f.name}” está vazio`);
    const c = classify(f.name, f.buf); if (c.tipo === 'audio') throw bad(`“${f.name}”: envie textos, imagens ou PDFs`);
    return { ...f, ...c };
  });
  const written = [];
  try {
    tx(() => {
      for (const f of ready) {
        const ext = extOf(f.name), rel = path.posix.join(pasta(p.id), crypto.randomBytes(12).toString('hex') + (ext ? `.${ext}` : ''));
        fs.mkdirSync(path.dirname(absPath(rel)), { recursive: true });
        written.push(rel); fs.writeFileSync(absPath(rel), f.buf);
        db.prepare('INSERT INTO landing_arquivos (pagina_id, nome, caminho, mime, tipo, tamanho) VALUES (?,?,?,?,?,?)').run(p.id, safeName(f.name), rel, f.mime, f.tipo, f.buf.length);
      }
    });
  } catch (e) { written.forEach(rm); throw e; }
  return getPage(uid, p.id);
}
const arquivo = (pid, fid) => db.prepare('SELECT * FROM landing_arquivos WHERE id = ? AND pagina_id = ?').get(Number(fid), pid);
export const getFile = (uid, id, fid) => arquivo(ownPage(uid, id).id, fid);
export function deleteFile(uid, id, fid) {
  const f = getFile(uid, id, fid); if (!f) throw missing();
  db.prepare('DELETE FROM landing_arquivos WHERE id = ?').run(f.id); rm(f.caminho);
  return getPage(uid, id);
}
// imagens que a página usa de verdade (arquivo:<id> no HTML ou no estilo): as únicas que um visitante pode baixar
export const imagensUsadas = (p, secoes) => [...new Set([p.css, ...secoes.filter(s => s.ativo).map(s => s.html)].join('\n').match(/\barquivo:\d+/g) || [])].map(x => Number(x.slice(8)));
export function arquivoPublico(p, fid) { const f = arquivo(p.id, fid); return f?.tipo === 'imagem' && imagensUsadas(p, secoesDe(p.id)).includes(f.id) ? f : null; }

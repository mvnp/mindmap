// Academy: projeto → curso ou mentoria → categoria → módulo → aula. O conteúdo é de uma Academy (lib/membros-areas.js): edita quem a administra,
// e o master edita o de todas. O aluno só abre os cursos em que está matriculado; os demais das Academies dele aparecem como vitrine.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { db, tx } from './db.js';
import { AuthError } from './auth.js';
import { LIMITS, absPath, classify, extOf, rm, safeName } from './conteudo.js';
import { areaAtiva, areaPadrao, gere, vincular, visiveis } from './membros-areas.js';
import { DIAS_NOVO, FORMATOS, IMAGENS, PAPEIS, MAX, NIVEIS, NIVEIS_CURSO, PROVEDORES, PROVEDORES_ATIVOS, TIPOS_CURSO, hashtagsDe, hoje, lerVideo, mesmaDuracao, slugDe } from './membros-core.js';

const COMUNS = `titulo TEXT NOT NULL,
  slug TEXT NOT NULL,                           -- endereço amigável, único entre irmãos
  resumo TEXT NOT NULL DEFAULT '',
  descricao TEXT NOT NULL DEFAULT '',
  ordem INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP`;
// capas e anexos. alvo_id sem chave estrangeira: aponta para tabelas diferentes
const ARQUIVOS = `
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  alvo TEXT NOT NULL CHECK (alvo IN ('curso', 'categoria', 'modulo', 'aula', 'comentario', 'produto', 'area')),
  alvo_id INTEGER NOT NULL,
  papel TEXT NOT NULL CHECK (papel IN ('capa', 'headline', 'feed', 'story', 'anexo')),
  nome TEXT NOT NULL,
  caminho TEXT NOT NULL,
  mime TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('texto', 'imagem', 'pdf', 'audio', 'planilha', 'documento')),
  tamanho INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
`;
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
  link_compra TEXT NOT NULL DEFAULT '',         -- antigo: quem vende hoje é o produto. Só vale para curso sem produto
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
  provedor TEXT,                                -- youtube ou bunny (vimeo e panda: em breve)
  video_id TEXT,
  duracao INTEGER NOT NULL DEFAULT 0,           -- segundos; base da regra dos 80%
  UNIQUE (pai_id, slug)
);
CREATE TABLE IF NOT EXISTS membros_arquivos (${ARQUIVOS});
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
);
CREATE TABLE IF NOT EXISTS membros_produtos (   -- o que se vende: um ou mais cursos, com preço e link de checkout. Dinheiro em centavos
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  titulo TEXT NOT NULL,
  resumo TEXT NOT NULL DEFAULT '',
  descricao TEXT NOT NULL DEFAULT '',
  hashtags TEXT NOT NULL DEFAULT '',
  landing TEXT NOT NULL DEFAULT '',
  checkout TEXT NOT NULL DEFAULT '',
  preco INTEGER NOT NULL DEFAULT 0,
  desconto_tipo TEXT NOT NULL DEFAULT 'percentual' CHECK (desconto_tipo IN ('percentual', 'valor')),
  desconto INTEGER NOT NULL DEFAULT 0,          -- pontos percentuais ou centavos, conforme o tipo
  oferta_fim TEXT NOT NULL DEFAULT '',          -- AAAA-MM-DDTHH:MM, horário de Brasília; depois disso vale o preço cheio
  condicao TEXT NOT NULL DEFAULT '',            -- "ou 12x de R$ 29,70"
  acesso_dias INTEGER NOT NULL DEFAULT 0,       -- 0 = vitalício
  garantia_dias INTEGER NOT NULL DEFAULT 0,
  selo TEXT NOT NULL DEFAULT '',
  ativo INTEGER NOT NULL DEFAULT 1,             -- 0 = fora da venda; quem comprou continua com acesso
  ordem INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS produto_caracteristicas (   -- o que o produto entrega, em pares: "Quadros" → "ilimitados"
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  produto_id INTEGER NOT NULL REFERENCES membros_produtos(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  valor TEXT NOT NULL DEFAULT '',
  ordem INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_produto_caracteristicas_p ON produto_caracteristicas(produto_id);
CREATE TABLE IF NOT EXISTS membros_produto_cursos (
  produto_id INTEGER NOT NULL REFERENCES membros_produtos(id) ON DELETE CASCADE,
  curso_id INTEGER NOT NULL REFERENCES membros_cursos(id) ON DELETE CASCADE,
  ordem INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (produto_id, curso_id)
);
CREATE TABLE IF NOT EXISTS membros_videos (     -- biblioteca de vídeos da Academy, na Bunny: lib/membros-videos.js
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  area_id INTEGER NOT NULL REFERENCES membros_areas(id) ON DELETE CASCADE,
  curso_id INTEGER REFERENCES membros_cursos(id) ON DELETE SET NULL,           -- a pasta. Nulo = a da Academy
  substitui INTEGER REFERENCES membros_videos(id) ON DELETE CASCADE,           -- arquivo novo a caminho: pronto, assume o lugar deste vídeo
  guid TEXT NOT NULL UNIQUE,                    -- id na Bunny
  colecao TEXT NOT NULL DEFAULT '',             -- pasta em que está na Bunny
  titulo TEXT NOT NULL,
  arquivo TEXT NOT NULL,                        -- nome e tamanho do original: reconhecem o mesmo arquivo para continuar um envio
  tamanho INTEGER NOT NULL,
  duracao INTEGER NOT NULL DEFAULT 0,
  situacao TEXT NOT NULL DEFAULT 'enviando' CHECK (situacao IN ('enviando', 'processando', 'pronto', 'erro')),
  erro TEXT NOT NULL DEFAULT '',
  encode INTEGER NOT NULL DEFAULT 0,            -- % da conversão
  miniatura TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_membros_videos_a ON membros_videos(area_id);
CREATE TABLE IF NOT EXISTS membros_video_pastas (   -- curso_id 0 = a pasta da Academy
  area_id INTEGER NOT NULL, curso_id INTEGER NOT NULL, colecao TEXT NOT NULL, nome TEXT NOT NULL,
  PRIMARY KEY (area_id, curso_id)
);
CREATE TABLE IF NOT EXISTS membros_videos_lixo (guid TEXT PRIMARY KEY);   -- a apagar na Bunny`);
const temColuna = (t, c) => db.prepare(`PRAGMA table_info(${t})`).all().some(x => x.name === c);
if (!temColuna('membros_cursos', 'hashtags')) db.exec("ALTER TABLE membros_cursos ADD COLUMN hashtags TEXT NOT NULL DEFAULT ''");
if (!temColuna('membros_matriculas', 'expira_em')) db.exec('ALTER TABLE membros_matriculas ADD COLUMN expira_em TEXT');   // último dia de acesso (AAAA-MM-DD); nulo = vitalício
// o que o produto libera: 'membros' (Academy) = os cursos dele; as outras são ferramentas, cadastradas no Catalog pelo master, sem Academy
if (!temColuna('membros_videos', 'formato')) db.exec("ALTER TABLE membros_videos ADD COLUMN formato TEXT NOT NULL DEFAULT ''");   // '16:9' | '9:16', lido da Bunny; vazio = ainda não se sabe. Não é o formato da capa
if (!temColuna('membros_produtos', 'sistema')) db.exec("ALTER TABLE membros_produtos ADD COLUMN sistema TEXT NOT NULL DEFAULT 'membros' CHECK (sistema IN ('membros', 'mindmap', 'roadmap', 'kanban', 'landing'))");
// o que é de antes das Academies, ou ficou sem nenhuma, vai para a do primeiro master
const COM_AREA = ['membros_projetos', 'membros_produtos'];
for (const t of COM_AREA) if (!temColuna(t, 'area_id')) db.exec(`ALTER TABLE ${t} ADD COLUMN area_id INTEGER REFERENCES membros_areas(id) ON DELETE SET NULL`);
export function adotar() {
  for (const t of COM_AREA) {
    const sem = `area_id IS NULL${t === 'membros_produtos' ? " AND sistema = 'membros'" : ''}`;   // os do Catalog não têm Academy mesmo
    if (db.prepare(`SELECT 1 FROM ${t} WHERE ${sem} LIMIT 1`).get() && areaPadrao()) db.prepare(`UPDATE ${t} SET area_id = ? WHERE ${sem}`).run(areaPadrao());
  }
}
adotar();
// banco de antes dos produtos ou da headline da Academy: a lista de alvos e papéis aceitos só muda recriando a tabela
const arquivosAntigos = () => !db.prepare("SELECT sql FROM sqlite_master WHERE name = 'membros_arquivos'").get().sql.includes("'area'");
if (arquivosAntigos()) tx(() => {
  const seq = db.prepare("SELECT seq FROM sqlite_sequence WHERE name = 'membros_arquivos'").get()?.seq ?? 0, c = 'id, alvo, alvo_id, papel, nome, caminho, mime, tipo, tamanho, created_at';
  db.exec(`CREATE TABLE membros_arquivos_n (${ARQUIVOS}); INSERT INTO membros_arquivos_n (${c}) SELECT ${c} FROM membros_arquivos; DROP TABLE membros_arquivos;
    ALTER TABLE membros_arquivos_n RENAME TO membros_arquivos; CREATE INDEX idx_membros_arquivos_a ON membros_arquivos(alvo, alvo_id);`);
  db.prepare("UPDATE sqlite_sequence SET seq = ? WHERE name = 'membros_arquivos'").run(seq);
});

export const TAB = { projeto: 'membros_projetos', curso: 'membros_cursos', categoria: 'membros_categorias', modulo: 'membros_modulos', aula: 'membros_aulas', produto: 'membros_produtos' };
export const bad = msg => new AuthError(400, msg);
export const missing = () => new AuthError(404, 'não encontrado');
const hash = t => (t ? t.split(',') : []);
export const um = (nivel, id) => db.prepare(`SELECT * FROM ${TAB[nivel]} WHERE id = ?`).get(Number(id));
const nivelOk = n => { if (!Object.hasOwn(NIVEIS, n)) throw bad('nível inválido'); return n; };
// Academy de qualquer item; undefined = o item não existe
export function areaDoItem(nivel, id) {
  if (nivel === 'area') return Number(id);
  let x = um(nivel, id);
  for (let n = NIVEIS[nivel]?.pai; x && n; n = NIVEIS[n].pai) x = um(n, x.pai_id);
  return x ? x.area_id : undefined;
}

/* ---------- acesso ---------- */
// acesso com prazo vale até o fim do último dia, e só com o cadastro do aluno ativo na Academy
export const matriculado = (uid, cursoId) => !!db.prepare(`SELECT 1 FROM membros_matriculas t WHERE user_id = ? AND curso_id = ? AND (expira_em IS NULL OR expira_em >= ?)
  AND NOT EXISTS (SELECT 1 FROM membros_cursos c JOIN membros_projetos p ON p.id = c.pai_id JOIN membros_alunos a ON a.area_id = p.area_id WHERE c.id = t.curso_id AND a.aluno_id = t.user_id AND a.ativo = 0)`).get(uid, cursoId, hoje());
// aula com o caminho até o projeto. Única porta para o conteúdo: sem matrícula ela nem existe; inativa, está bloqueada
export function acessoAula(user, id) {
  const a = db.prepare(`SELECT a.*, m.ativo AS m_ativo, c.ativo AS c_ativo, k.id AS curso_id, p.area_id AS area, p.slug || '/' || k.slug || '/' || c.slug || '/' || m.slug || '/' || a.slug AS caminho
    FROM membros_aulas a JOIN membros_modulos m ON m.id = a.pai_id JOIN membros_categorias c ON c.id = m.pai_id JOIN membros_cursos k ON k.id = c.pai_id JOIN membros_projetos p ON p.id = k.pai_id WHERE a.id = ?`).get(Number(id));
  const meu = a && gere(user, a.area); if (!a || (!meu && !(areaAtiva(a.area) && matriculado(user.id, a.curso_id)))) throw missing();
  if (!meu && !(a.m_ativo && a.c_ativo)) throw new AuthError(403, 'Este conteúdo está bloqueado no momento');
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
// arquivo que a pessoa pode abrir: capa, quem enxerga a Academy (a vitrine também mostra); anexo, só quem abre a aula
export function getArquivo(user, id) {
  const f = db.prepare('SELECT * FROM membros_arquivos WHERE id = ?').get(Number(id)); if (!f) throw missing();
  if (f.papel !== 'anexo') { if (!visiveis(user)(areaDoItem(f.alvo, f.alvo_id))) throw missing(); return f; }
  const aula = f.alvo === 'aula' ? f.alvo_id : db.prepare('SELECT aula_id FROM membros_comentarios WHERE id = ?').get(f.alvo_id)?.aula_id;
  acessoAula(user, aula ?? 0);
  return f;
}

/* ---------- a árvore que a tela usa ---------- */
// Só títulos, capas e progresso: texto, anexos e link do vídeo vêm de getAula. bloqueado: categoria ou módulo inativo.
// liberado = false: curso da vitrine (sem matrícula), sem nada do que há dentro. area: só esta; sem ela, todas as que a pessoa enxerga
export function arvore(user, area) {
  adotar(); const ve = visiveis(user);
  const todos = n => db.prepare(`SELECT * FROM ${TAB[n]} ORDER BY ordem, id`).all();
  const meus = new Map(db.prepare('SELECT curso_id, expira_em FROM membros_matriculas WHERE user_id = ?').all(user.id).map(m => [m.curso_id, m.expira_em])), dia = hoje();
  const capas = new Map(db.prepare("SELECT id, alvo, alvo_id, papel FROM membros_arquivos WHERE papel != 'anexo' ORDER BY id").all().map(f => [`${f.alvo}/${f.alvo_id}/${f.papel}`, f.id]));
  const capa = (alvo, id, papel = 'capa') => capas.get(`${alvo}/${id}/${papel}`) ?? null;
  const prog = new Map(db.prepare('SELECT aula_id, assistido, concluida_em, visto_em FROM membros_progresso WHERE user_id = ?').all(user.id).map(p => [p.aula_id, p]));
  const novoDesde = new Date(Date.now() - DIAS_NOVO * 864e5).toISOString().slice(0, 19).replace('T', ' ');
  const por = n => Map.groupBy(todos(n), x => x.pai_id), cursos = por('curso'), cats = por('categoria'), mods = por('modulo'), aulas = por('aula');
  const base = x => ({ id: x.id, titulo: x.titulo, slug: x.slug, resumo: x.resumo });
  return todos('projeto').filter(p => ve(p.area_id) && (!area || p.area_id === area)).map(p => ({ p, meu: gere(user, p.area_id) })).map(({ p, meu }) => ({
    ...base(p), area: p.area_id, suporte: p.suporte, url: `/membros/${p.slug}`,
    cursos: (cursos.get(p.id) || []).map(c => {
      const ate = meus.get(c.id) ?? null, liberado = meu || (meus.has(c.id) && (!ate || ate >= dia)), url = `/membros/${p.slug}/${c.slug}`;
      const curso = { ...base(c), url, liberado, tipo: c.tipo, formato: c.formato, capa: capa('curso', c.id), headline: capa('curso', c.id, 'headline'), hashtags: hash(c.hashtags), ate: meu ? null : ate, instrutor: c.instrutor, nivel: c.nivel, descricao: c.descricao, link_compra: c.link_compra, ano: Number(c.created_at.slice(0, 4)), categorias: [] };
      if (liberado) curso.categorias = (cats.get(c.id) || []).map(g => ({
        ...base(g), url: `${url}/${g.slug}`, formato: g.formato, ativo: !!g.ativo, bloqueado: !g.ativo, capa: capa('categoria', g.id), descricao: g.descricao,
        modulos: (mods.get(g.id) || []).map(m => {
          const bloqueado = !g.ativo || !m.ativo, murl = `${url}/${g.slug}/${m.slug}`, aberto = meu || !bloqueado;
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
  const m = db.prepare('SELECT m.id, m.conteudo, m.ativo, c.ativo AS c_ativo, c.pai_id AS curso_id, p.area_id AS area FROM membros_modulos m JOIN membros_categorias c ON c.id = m.pai_id JOIN membros_cursos k ON k.id = c.pai_id JOIN membros_projetos p ON p.id = k.pai_id WHERE m.id = ?').get(Number(id));
  const meu = m && gere(user, m.area); if (!m || (!meu && !(areaAtiva(m.area) && matriculado(user.id, m.curso_id)))) throw missing();
  if (!meu && !(m.ativo && m.c_ativo)) throw new AuthError(403, 'Este conteúdo está bloqueado no momento');
  return { id: m.id, conteudo: m.conteudo };
}
export function getAula(user, id) {
  const a = acessoAula(user, id), p = db.prepare('SELECT * FROM membros_progresso WHERE user_id = ? AND aula_id = ?').get(user.id, a.id);
  const v = a.provedor === 'bunny' && a.video_id ? videoBunny(a.video_id) : null;
  return {
    id: a.id, titulo: a.titulo, resumo: a.resumo, descricao: a.descricao, conteudo: a.conteudo, hashtags: hash(a.hashtags), duracao: a.duracao,
    video: a.video_id ? { provedor: a.provedor, id: a.video_id, pronto: a.provedor !== 'bunny' || v?.situacao === 'pronto', formato: v?.formato || '16:9' } : null, arquivos: anexosDe('aula', a.id),
    progresso: { assistido: p?.assistido ?? 0, posicao: p?.posicao ?? 0, concluida: !!p?.concluida_em },
  };
}

/* ---------- edição. Quem pode mexer em quê: `regras`, em lib/membros-produtos.js. Aqui, nada atravessa de uma Academy para outra ---------- */
// { capa, headline, … }: a imagem de cada papel ou null
export const imagensDe = (nivel, id) => Object.fromEntries(['capa', ...Object.keys(IMAGENS)].map(p => [p, arquivosDe(nivel, id, p).map(semCaminho).at(-1) ?? null]));
// tudo o que o formulário precisa
export function getItem(nivel, id) {
  const x = um(nivelOk(nivel), id); if (!x) throw missing();
  if ('hashtags' in x) x.hashtags = hash(x.hashtags);
  return { ...x, ...imagensDe(nivel, x.id), arquivos: anexosDe(nivel, x.id) };
}
export const linha = (v, max, nome) => { const t = String(v ?? '').replace(/\s+/g, ' ').trim(); if (t.length > max) throw bad(`${nome}: o limite é de ${max} caracteres`); return t; };
export const texto = (v, max, nome) => { const t = String(v ?? '').trim(); if (t.length > max) throw bad(`${nome}: o limite é de ${max} caracteres`); return t; };
export const opcao = (v, lista, nome) => { if (!lista.includes(v)) throw bad(`${nome}: valor inválido`); return v; };
export function link(v, nome, extras = []) {
  const t = linha(v, MAX.link, nome); if (!t) return '';
  const com = /^[a-z][a-z\d+.-]*:/i.test(t) ? t : `https://${t}`;
  try { if (['https:', 'http:', ...extras].includes(new URL(com).protocol)) return com; } catch {}
  throw bad(`${nome}: informe um endereço válido`);
}
const RESERVADOS = { projeto: ['perfil', 'area'] };   // /membros/perfil é uma página e /membros/area/<endereço>, a de uma Academy
export function slugLivre(nivel, paiId, pedido, menos = 0) {
  const raiz = slugDe(pedido) || nivel, dono = nivel === 'projeto' ? '' : 'AND pai_id = ?';
  for (let n = 1; ; n++) {
    const s = n > 1 ? `${raiz}-${n}` : raiz;
    if (!RESERVADOS[nivel]?.includes(s) && !db.prepare(`SELECT 1 FROM ${TAB[nivel]} WHERE slug = ? AND id != ? ${dono}`).get(s, menos, ...(dono ? [paiId] : []))) return s;
  }
}
const videoBunny = id => db.prepare('SELECT area_id, duracao, situacao, formato FROM membros_videos WHERE guid = ? AND substitui IS NULL').get(id.split('/')[1]);
// o vídeo da aula mudou. O que foi assistido só continua valendo se o novo tem praticamente a mesma duração: é a mesma aula, em outro arquivo ou em outro serviço
export function trocouVideo(aula, antes, depois) {
  if (mesmaDuracao(antes, depois)) return;
  db.prepare("UPDATE membros_progresso SET trechos = '[]', assistido = 0, posicao = 0 WHERE aula_id = ?").run(aula);
}
// campos do nível; `antes` = item que já existe (campo não enviado fica como está). area: a do item, para a aula só usar vídeos da biblioteca dela
function campos(nivel, b, antes, area) {
  const f = { tipo: 'curso', formato: '3:4', ativo: 1, duracao: 0, ...antes, ...b };
  const o = { titulo: linha(f.titulo, MAX.titulo, 'Título'), resumo: texto(f.resumo, MAX.resumo, 'Resumo'), descricao: texto(f.descricao, MAX.descricao, 'Descrição') };
  if (!o.titulo) throw bad('Informe o título');
  if (nivel === 'projeto') o.suporte = link(f.suporte, 'Link de suporte', ['mailto:', 'tel:']);
  if (nivel === 'curso') Object.assign(o, { tipo: opcao(f.tipo, Object.keys(TIPOS_CURSO), 'Tipo'), instrutor: linha(f.instrutor, MAX.instrutor, 'Instrutor(a)'), nivel: opcao(f.nivel || '', ['', ...NIVEIS_CURSO], 'Nível'), link_compra: link(f.link_compra, 'Link de compra'), hashtags: hashtagsDe(f.hashtags ?? '').join(',') });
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
      if (!v) throw bad('Link de vídeo não reconhecido. Envie o arquivo ou cole o endereço de um vídeo do YouTube.');
      if (!PROVEDORES_ATIVOS.includes(v.provedor)) throw bad(`Vídeos do ${PROVEDORES[v.provedor]} ainda não são aceitos. Por enquanto, use o YouTube.`);
      const nosso = v.provedor === 'bunny' ? videoBunny(v.id) : null;
      if (v.provedor === 'bunny' && (!nosso || nosso.area_id !== area)) throw bad('Este vídeo não está na biblioteca desta Academy. Envie o arquivo ou escolha um da lista.');
      o.provedor = v.provedor; o.video_id = v.id; o.duracao = nosso?.duracao || Math.round(Number(f.duracao) || 0);
      if (!(o.duracao > 0 && o.duracao <= 86400)) throw bad('Informe a duração do vídeo: é com ela que se confere se o aluno assistiu 80%.');
    }
  }
  return o;
}
// files: cada um com `campo` = um dos papéis do nível ou "arquivos". reusar: { papel: id } copia a imagem de outro item da mesma Academy (as capas do curso, no produto)
export function separar(nivel, files, reusar, area) {
  const imagens = {}, anexos = conferir(files.filter(f => f.campo === 'arquivos'), 'aula');
  for (const f of files) if (f.campo !== 'arquivos') imagens[f.campo] ??= conferir([f], 'capa')[0];
  for (const [p, id] of Object.entries(reusar && typeof reusar === 'object' ? reusar : {})) {
    const a = imagens[p] ? null : db.prepare("SELECT * FROM membros_arquivos WHERE id = ? AND papel != 'anexo'").get(Number(id));
    if (a && areaDoItem(a.alvo, a.alvo_id) === area && fs.existsSync(absPath(a.caminho))) imagens[p] = { ...a, name: a.nome, de: a.caminho };
  }
  if (Object.keys(imagens).some(p => !PAPEIS[nivel].includes(p)) || (anexos.length && nivel !== 'aula')) throw bad('Este item não aceita esse arquivo');
  return { imagens, anexos };
}
// remover: ids de anexos · tirar: ['capa', 'headline', …] · imagem nova substitui a antiga. Devolve os caminhos que saem do disco depois
export function trocarArquivos(nivel, id, { imagens, anexos }, { remover, tirar }, gravar) {
  const fora = new Set((Array.isArray(remover) ? remover : []).map(Number)), tira = Array.isArray(tirar) ? tirar : [];
  const sair = [...arquivosDe(nivel, id).filter(a => fora.has(a.id)), ...PAPEIS[nivel].filter(p => imagens[p] || tira.includes(p)).flatMap(p => arquivosDe(nivel, id, p))];
  for (const a of sair) db.prepare('DELETE FROM membros_arquivos WHERE id = ?').run(a.id);
  if (arquivosDe(nivel, id).length + anexos.length > LIMITS.arquivosPorBloco) throw bad(`No máximo ${LIMITS.arquivosPorBloco} anexos por aula`);
  for (const [p, f] of Object.entries(imagens)) gravar(nivel, id, p, [f]);
  gravar(nivel, id, 'anexo', anexos);
  return sair.map(a => a.caminho);
}

// area: só para projeto; o resto é da Academy do item de cima
export function createItem(nivel, { pai, slug, remover, tirar, reusar, area = areaPadrao(), ...b }, files = []) {
  const n = NIVEIS[nivelOk(nivel)], paiId = n.pai ? um(n.pai, pai)?.id : null; if (n.pai && !paiId) throw bad(`Escolha onde ${nivel === 'aula' || nivel === 'categoria' ? 'a' : 'o'} ${n.nome} vai ficar`);
  const onde = paiId ? areaDoItem(n.pai, paiId) : area, f = campos(nivel, b, undefined, onde), arq = separar(nivel, files, reusar, onde);
  return getItem(nivel, comArquivos(gravar => {
    f.slug = slugLivre(nivel, paiId, slug || f.titulo);
    f.ordem = db.prepare(`SELECT COALESCE(MAX(ordem), 0) + 1 AS n FROM ${TAB[nivel]} ${paiId ? 'WHERE pai_id = ?' : ''}`).get(...(paiId ? [paiId] : [])).n;
    if (paiId) f.pai_id = paiId; else f.area_id = area;
    const k = Object.keys(f), id = Number(db.prepare(`INSERT INTO ${TAB[nivel]} (${k.join(', ')}) VALUES (${k.map(() => '?').join(',')})`).run(...k.map(c => f[c])).lastInsertRowid);
    trocarArquivos(nivel, id, arq, {}, gravar);
    return id;
  }));
}
// o endereço só muda quando pedem: links já enviados continuam valendo depois de trocar o título
export function updateItem(nivel, id, { pai, slug, remover, tirar, reusar, ...b }, files = []) {
  const x = um(nivelOk(nivel), id); if (!x) throw missing();
  const onde = areaDoItem(nivel, x.id), f = campos(nivel, b, x, onde), arq = separar(nivel, files, reusar, onde);
  const sair = comArquivos(gravar => {
    if (slug !== undefined && slugDe(slug) !== x.slug) f.slug = slugLivre(nivel, x.pai_id, slug || f.titulo, x.id);
    const k = Object.keys(f);
    db.prepare(`UPDATE ${TAB[nivel]} SET ${k.map(c => `${c} = ?`).join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(...k.map(c => f[c]), x.id);
    if (nivel === 'aula' && (f.video_id !== x.video_id || f.provedor !== x.provedor)) trocouVideo(x.id, x.duracao, f.duracao);
    return trocarArquivos(nivel, x.id, arq, { remover, tirar }, gravar);
  });
  sair.forEach(rm);
  return getItem(nivel, x.id);
}
// ids, em ordem, do que mora em `paiId` ou, sem ele, dos projetos da Academy
const moram = (nivel, paiId, area) => db.prepare(`SELECT id FROM ${TAB[nivel]} WHERE ${paiId ? 'pai_id = ?' : 'area_id IS ?'} ORDER BY ordem, id`).all(paiId || area).map(r => r.id);
const mesmaArea = (nivel, id, paiNivel, pai) => { if (paiNivel && areaDoItem(nivel, id) !== areaDoItem(paiNivel, pai)) throw bad('Não dá para levar um item para outra Academy'); };
// d: -1 sobe (ou vai para a esquerda), 1 desce
export function moveItem(nivel, id, d) {
  const x = um(nivelOk(nivel), id); if (!x) throw missing();
  tx(() => {
    const ids = moram(nivel, x.pai_id, x.area_id), k = ids.indexOf(x.id), j = k + (Number(d) < 0 ? -1 : 1);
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
  mesmaArea(nivel, x.id, n.pai, destino);
  const nome = titulo === undefined ? `${x.titulo.slice(0, MAX.titulo - 8)} (cópia)` : linha(titulo, MAX.titulo, 'Título'); if (!nome) throw bad('Informe o título');
  return comArquivos(gravar => {
    const copiar = (nv, o, paiId, muda) => {
      const { id: de, created_at, updated_at, ...c } = { ...o, ...(paiId ? { pai_id: paiId } : {}), ...muda }, k = Object.keys(c);
      const novo = Number(db.prepare(`INSERT INTO ${TAB[nv]} (${k.join(', ')}) VALUES (${k.map(() => '?').join(',')})`).run(...k.map(y => c[y])).lastInsertRowid);
      for (const papel of [...PAPEIS[nv], 'anexo']) gravar(nv, novo, papel, arquivosDe(nv, de, papel).filter(a => fs.existsSync(absPath(a.caminho))).map(a => ({ ...a, name: a.nome, de: a.caminho })));
      const f = NIVEIS[nv].filho; if (f) for (const y of db.prepare(`SELECT * FROM ${TAB[f]} WHERE pai_id = ? ORDER BY ordem, id`).all(de)) copiar(f, y, novo);
      return novo;
    };
    const irmaos = moram(nivel, destino, x.area_id);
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
  const area = areaDoItem(nivel, quer[0]); if (quer.some(i => areaDoItem(nivel, i) !== area)) throw bad('Os itens precisam ser da mesma Academy');
  if (quer.length) mesmaArea(nivel, quer[0], n.pai, destino);
  tx(() => {
    const la = moram(nivel, destino, area ?? null);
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

// tira a pessoa da Academy: perde os cursos dela; a conta, o progresso e as outras Academies continuam. Dentro da transação
export function desligar(area, uid) { setMatriculas(uid, [], area); db.prepare('DELETE FROM membros_alunos WHERE area_id = ? AND aluno_id = ?').run(area, uid); }

/* ---------- matrículas. area: só os cursos dela ---------- */
const matr = (uid, area) => db.prepare(`SELECT t.curso_id, t.expira_em FROM membros_matriculas t JOIN membros_cursos c ON c.id = t.curso_id JOIN membros_projetos p ON p.id = c.pai_id WHERE t.user_id = ? ${area ? 'AND p.area_id = ?' : ''} ORDER BY t.curso_id`).all(uid, ...(area ? [area] : []));
export const matriculasDe = (uid, area) => matr(uid, area).map(r => r.curso_id);
// { curso: último dia de acesso }, só dos que têm prazo
export const prazosDe = (uid, area) => Object.fromEntries(matr(uid, area).filter(r => r.expira_em).map(r => [r.curso_id, r.expira_em]));
// cada item é o id do curso (o prazo fica como está) ou { id, ate }: ate = 'AAAA-MM-DD', vazio = vitalício.
// Com `area`, só aceita cursos dela e não encosta nos das outras. Quem ganha um curso vira aluno da Academy dele
export function setMatriculas(uid, cursos, area) {
  const l = Array.isArray(cursos) ? cursos.map(c => (c && typeof c === 'object' ? { id: Number(c.id), ate: c.ate || null } : { id: Number(c) })) : null;
  if (!l || l.some(c => !um('curso', c.id) || (area && areaDoItem('curso', c.id) !== area))) throw bad('Curso inválido');
  if (l.some(c => c.ate && !(/^\d{4}-\d{2}-\d{2}$/.test(c.ate) && !Number.isNaN(Date.parse(c.ate))))) throw bad('Prazo de acesso inválido');
  const quer = new Set(l.map(c => c.id));
  for (const c of matriculasDe(uid, area)) if (!quer.has(c)) db.prepare('DELETE FROM membros_matriculas WHERE user_id = ? AND curso_id = ?').run(uid, c);
  for (const c of l) {
    db.prepare('INSERT OR IGNORE INTO membros_matriculas (user_id, curso_id) VALUES (?,?)').run(uid, c.id);
    vincular(areaDoItem('curso', c.id), uid);
    if (c.ate !== undefined) db.prepare('UPDATE membros_matriculas SET expira_em = ? WHERE user_id = ? AND curso_id = ?').run(c.ate, uid, c.id);
  }
}

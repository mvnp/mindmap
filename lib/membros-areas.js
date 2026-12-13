// Academies. Cada uma tem nome, endereço, projetos, produtos e alunos, e é administrada por um ou mais usuários (professores).
// Um professor pode ter várias Academies, e a mesma pessoa pode ser aluna de várias. O master entra em todas, uma de cada vez.
// Criar, desativar, excluir e vincular usuários é só do master: lib/membros-areas-admin.js.
import { db, tx } from './db.js';
import { AuthError } from './auth.js';
import { ferramentasDe, pode } from './ferramentas.js';
import { slugDe } from './membros-core.js';

const haviaAreas = !!db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'membros_areas'").get();
db.exec(`
CREATE TABLE IF NOT EXISTS membros_areas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nome TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,                    -- /membros/area/<slug>
  ativo INTEGER NOT NULL DEFAULT 1,             -- 0 = os alunos não veem; quem administra continua editando
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS membros_area_usuarios (   -- quem administra. Só vale para quem tem o perfil professor (ou é master)
  area_id INTEGER NOT NULL REFERENCES membros_areas(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (area_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_membros_area_usuarios_u ON membros_area_usuarios(user_id);
CREATE TABLE IF NOT EXISTS membros_alunos (     -- quem é aluno de qual Academy. Os cursos liberados ficam em membros_matriculas
  area_id INTEGER NOT NULL REFERENCES membros_areas(id) ON DELETE CASCADE,
  aluno_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ativo INTEGER NOT NULL DEFAULT 0,             -- 1 = liberado. Todo aluno nasce inativo: só entra depois que o professor libera ou que uma compra é confirmada
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (area_id, aluno_id)
);
CREATE INDEX IF NOT EXISTS idx_membros_alunos_a ON membros_alunos(aluno_id);`);
// a headline da página inicial. Vazias, vale o destaque automático. A capa fica em membros_arquivos (alvo 'area')
const colunas = db.prepare('PRAGMA table_info(membros_areas)').all().map(c => c.name);
for (const c of ['titulo', 'categoria', 'resumo', 'descricao']) if (!colunas.includes(c)) db.exec(`ALTER TABLE membros_areas ADD COLUMN ${c} TEXT NOT NULL DEFAULT ''`);

// banco novo: a tabela dos arquivos só nasce com lib/membros.js
const capaDe = id => { try { return db.prepare("SELECT MAX(id) AS id FROM membros_arquivos WHERE alvo = 'area' AND alvo_id = ? AND papel = 'headline'").get(id).id; } catch { return null; } };
const ver = a => a && { id: a.id, nome: a.nome, slug: a.slug, ativo: !!a.ativo, url: `/membros/area/${a.slug}`, titulo: a.titulo, categoria: a.categoria, resumo: a.resumo, descricao: a.descricao, headline: capaDe(a.id) };
export const areaDe = id => ver(db.prepare('SELECT * FROM membros_areas WHERE id = ?').get(Number(id)));
const minhas = uid => db.prepare('SELECT area_id AS id FROM membros_area_usuarios WHERE user_id = ? ORDER BY area_id').all(uid).map(r => r.id);
export function slugLivre(pedido, menos = 0) {
  const raiz = slugDe(pedido) || 'area';
  for (let n = 1; ; n++) { const s = n > 1 ? `${raiz}-${n}` : raiz; if (!db.prepare('SELECT 1 FROM membros_areas WHERE slug = ? AND id != ?').get(s, menos)) return s; }
}
// onde fica o que não tem Academy: a mais antiga do primeiro master, criada se não houver nenhuma. null = ainda não há master
export function areaPadrao() {
  const m = db.prepare('SELECT id FROM users WHERE master = 1 ORDER BY bloqueado, id LIMIT 1').get()?.id; if (!m) return null;
  const a = minhas(m)[0] ?? db.prepare('SELECT MIN(id) AS id FROM membros_areas').get().id; if (a) return a;
  return tx(() => {
    const id = Number(db.prepare('INSERT INTO membros_areas (nome, slug) VALUES (?,?)').run('LUMEN', slugLivre('LUMEN')).lastInsertRowid);
    db.prepare('INSERT INTO membros_area_usuarios (area_id, user_id) VALUES (?,?)').run(id, m); return id;
  });
}
// banco de quando havia uma Academy só: todo aluno era dela
if (!haviaAreas && areaPadrao()) db.prepare("INSERT OR IGNORE INTO membros_alunos (area_id, aluno_id, ativo) SELECT ?, id, 1 FROM users WHERE master = 0 AND ',' || ferramentas || ',' LIKE '%,membros,%'").run(areaPadrao());

/* ---------- quem pode o quê ---------- */
export const ehProfessor = user => pode(user, 'professor');
export const vinculado = (uid, area) => !!db.prepare('SELECT 1 FROM membros_area_usuarios WHERE user_id = ? AND area_id = ?').get(uid, area ?? 0);
// cria, edita, vê relatório e modera
export const gere = (user, area) => user.master || (ehProfessor(user) && vinculado(user.id, area));
export const areaAtiva = id => !!areaDe(id ?? 0)?.ativo;
// Academies em que a pessoa é aluna. A matrícula também conta, para um backup antigo do banco não esconder nada
const inscricoes = (uid, filtro) => db.prepare(`SELECT id FROM membros_areas WHERE ${filtro} AND id IN (SELECT area_id FROM membros_alunos WHERE aluno_id = ?
  UNION SELECT p.area_id FROM membros_matriculas t JOIN membros_cursos c ON c.id = t.curso_id JOIN membros_projetos p ON p.id = c.pai_id WHERE t.user_id = ?)`).all(uid, uid).map(r => r.id);
// Academy ativa em que o cadastro do aluno também está ativo
const ondeEstuda = uid => inscricoes(uid, `ativo = 1 AND id NOT IN (SELECT area_id FROM membros_alunos WHERE ativo = 0 AND aluno_id = ${Number(uid)})`);
// vale também para a Academy desativada e para o aluno inativo
export const inscritoEm = (uid, area) => inscricoes(uid, '1 = 1').includes(area);
// → função: a pessoa enxerga esta Academy?
export function visiveis(user) { const s = user.master ? null : new Set(ondeEstuda(user.id)); return area => gere(user, area) || s.has(area); }
// Academy pedida pela tela (vazio = a primeira da pessoa), só se ela puder administrar
export function areaPedida(user, id) {
  const a = id ? Number(id) : minhas(user.id)[0] ?? (user.master ? areaPadrao() : 0);
  if (!a || !gere(user, a) || !areaDe(a)) throw new AuthError(403, id ? 'Você não administra esta Academy' : 'Você ainda não tem uma Academy. Peça ao administrador.');
  return a;
}

/* ---------- nome e endereço ---------- */
export const MAX_NOME = 40;
export function nomeDaArea(v) {
  const nome = String(v ?? '').replace(/\s+/g, ' ').trim();
  if (!nome || nome.length > MAX_NOME) throw new AuthError(400, `Informe o nome da Academy, com até ${MAX_NOME} caracteres`);
  return nome;
}
// o endereço só muda quando pedem: links já enviados continuam valendo
export function gravarNome(id, b) {
  const a = areaDe(id), nome = nomeDaArea(b.nome ?? a.nome), slug = b.slug !== undefined && slugDe(b.slug) !== a.slug ? slugLivre(b.slug || nome, a.id) : a.slug;
  db.prepare('UPDATE membros_areas SET nome = ?, slug = ? WHERE id = ?').run(nome, slug, a.id);
}
// quem administra. pode = tem o perfil de professor ou é master
export const responsaveis = id => db.prepare('SELECT u.id, u.nome, u.sobrenome, u.email, u.master, u.ferramentas FROM membros_area_usuarios v JOIN users u ON u.id = v.user_id WHERE v.area_id = ? ORDER BY u.nome COLLATE NOCASE, u.id').all(id).map(u => ({ id: u.id, nome: `${u.nome} ${u.sobrenome}`.trim(), email: u.email, pode: ferramentasDe(u).includes('professor') }));
// as Academies que a pessoa abre, as dela primeiro. O master vê todas
export function areasDe(user) {
  const todas = () => db.prepare('SELECT * FROM membros_areas').all(); let l = todas();
  if (user.master && !l.length) { areaPadrao(); l = todas(); }
  const suas = new Set(ehProfessor(user) ? minhas(user.id) : []), estuda = new Set(user.master ? [] : ondeEstuda(user.id));
  return l.filter(a => user.master || suas.has(a.id) || estuda.has(a.id)).map(a => ({
    ...ver(a), professores: responsaveis(a.id).filter(u => u.pode).map(u => u.nome).join(', '), minha: suas.has(a.id), gere: user.master || suas.has(a.id),
  })).sort((a, b) => b.minha - a.minha || a.nome.localeCompare(b.nome, 'pt-BR'));
}
// { endereço do projeto: Academy }, para a tela saber de qual Academy é a página aberta
export const projetosDe = areas => Object.fromEntries(db.prepare('SELECT slug, area_id FROM membros_projetos').all().filter(p => areas.some(a => a.id === p.area_id)).map(p => [p.slug, p.area_id]));

/* ---------- vínculo do aluno ---------- */
// quem administra a Academy não é aluno dela. ativo: só para quem está entrando; quem já era aluno fica como está
export const vincular = (area, aluno, ativo = 0) => { if (area && !vinculado(aluno, area)) db.prepare('INSERT OR IGNORE INTO membros_alunos (area_id, aluno_id, ativo) VALUES (?,?,?)').run(area, aluno, ativo ? 1 : 0); };
// aluno cadastrado em Usuários sem curso nenhum: fica na Academy do master que cadastrou, para ver a vitrine dela
export function vincularPadrao(uid, master) {
  const u = db.prepare('SELECT master, ferramentas FROM users WHERE id = ?').get(uid), f = String(u?.ferramentas).split(',');
  if (u && !u.master && f.includes('membros') && !f.includes('professor') && !db.prepare('SELECT 1 FROM membros_alunos WHERE aluno_id = ?').get(uid)) vincular(minhas(master ?? 0)[0] ?? areaPadrao(), uid);
}
// deixou de ser professor: nas Academies que administrava, fica como aluno. Dentro da transação
export function rebaixar(uid) {
  const u = db.prepare('SELECT master, ferramentas FROM users WHERE id = ?').get(uid); if (ferramentasDe(u).includes('professor')) return;
  for (const a of minhas(uid)) { db.prepare('DELETE FROM membros_area_usuarios WHERE area_id = ? AND user_id = ?').run(a, uid); vincular(a, uid, 1); }
}
// conta excluída: a Academy que só ela administrava passa para outra pessoa, com tudo dentro, e ninguém perde o que comprou. Dentro da transação
export function herdar(de, para) {
  for (const a of minhas(de)) if (!responsaveis(a).some(u => u.pode && u.id !== de)) {
    db.prepare('INSERT OR IGNORE INTO membros_area_usuarios (area_id, user_id) VALUES (?,?)').run(a, para);
    db.prepare('DELETE FROM membros_alunos WHERE area_id = ? AND aluno_id = ?').run(a, para);
  }
}

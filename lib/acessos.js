// O que abre a porta além do que o master marca na conta: as compras (compras) e, para o aluno, o cadastro liberado em alguma Academy (membros_alunos.ativo).
// Não importa lib/auth.js, que depende daqui: as tabelas existem antes de qualquer sessão ser lida.
import { db } from './db.js';
import { arrumar, ehAluno, ferramentasDe } from './ferramentas.js';
import { hoje } from './membros-core.js';

const colunas = t => db.prepare(`PRAGMA table_info(${t})`).all().map(c => c.name);
// dados do aluno. telefone e whatsapp: só dígitos · aniversario: AAAA-MM-DD
for (const c of ['whatsapp', 'aniversario']) if (!colunas('users').includes(c)) db.exec(`ALTER TABLE users ADD COLUMN ${c} TEXT`);
// quem já era aluno quando a coluna surgiu continua entrando; os novos nascem inativos. Num banco novo, a tabela já vem com ela (lib/membros-areas.js)
if (colunas('membros_alunos').length && !colunas('membros_alunos').includes('ativo')) db.exec('ALTER TABLE membros_alunos ADD COLUMN ativo INTEGER NOT NULL DEFAULT 0; UPDATE membros_alunos SET ativo = 1;');

// A compra guarda uma cópia de tudo o que a sustenta: mudar ou excluir o produto, a Academy ou a conta não muda o que foi vendido. Regras: lib/compras.js
db.exec(`
CREATE TABLE IF NOT EXISTS compras (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,                 -- quem comprou
  comprador TEXT NOT NULL,                      -- nome e e-mail na hora da compra
  email TEXT NOT NULL,
  produto_id INTEGER REFERENCES membros_produtos(id) ON DELETE SET NULL,   -- o que comprou
  produto TEXT NOT NULL,                        -- título do produto na hora da compra
  area_id INTEGER REFERENCES membros_areas(id) ON DELETE SET NULL,         -- Academy que vendeu; nula nos produtos do Catalog
  sistema TEXT NOT NULL CHECK (sistema IN ('membros', 'mindmap', 'roadmap', 'kanban', 'landing')),   -- membros = Academy
  tipo TEXT NOT NULL CHECK (tipo IN ('software', 'curso')),
  comprado_em TEXT NOT NULL,                    -- AAAA-MM-DDTHH:MM, horário de Brasília
  validade TEXT,                                -- último dia de acesso, AAAA-MM-DD; nula = vitalícia
  valor INTEGER NOT NULL DEFAULT 0,             -- centavos
  checkout TEXT NOT NULL DEFAULT '',            -- link em que foi paga
  transacao TEXT NOT NULL DEFAULT '',           -- código da compra na plataforma de pagamento
  ativo INTEGER NOT NULL DEFAULT 1,             -- 0 = cancelada ou estornada: o acesso que veio dela sai
  registrado_por INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_compras_u ON compras(user_id);
CREATE INDEX IF NOT EXISTS idx_compras_p ON compras(produto_id);
CREATE TABLE IF NOT EXISTS compra_caracteristicas (   -- as do produto, como estavam na hora da compra
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  compra_id INTEGER NOT NULL REFERENCES compras(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  valor TEXT NOT NULL DEFAULT '',
  ordem INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_compra_caracteristicas_c ON compra_caracteristicas(compra_id);
CREATE TABLE IF NOT EXISTS compra_cursos (      -- os cursos que a compra liberou
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  compra_id INTEGER NOT NULL REFERENCES compras(id) ON DELETE CASCADE,
  curso_id INTEGER REFERENCES membros_cursos(id) ON DELETE SET NULL,
  titulo TEXT NOT NULL,
  antes TEXT                                    -- acesso que a pessoa já tinha sem ser por compra: '' = vitalício, data ou nulo = nenhum. É o que volta se a compra for cancelada
);
CREATE INDEX IF NOT EXISTS idx_compra_cursos_c ON compra_cursos(compra_id);`);

// ferramentas que a pessoa tem por compra ativa e dentro da validade. A Academy não entra: o acesso dela é por curso (membros_matriculas)
export const compradasDe = uid => db.prepare("SELECT DISTINCT sistema FROM compras WHERE user_id = ? AND ativo = 1 AND sistema != 'membros' AND (validade IS NULL OR validade >= ?)").all(uid, hoje()).map(r => r.sistema);
// as marcadas na conta + as compradas. u: linha de users
export const ferramentasDaConta = u => (u.master ? ferramentasDe(u) : arrumar([...ferramentasDe(u), ...compradasDe(u.id)]));

const temAlunos = () => !!db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'membros_alunos'").get();
// O aluno que só tem a Academy não passa do login enquanto nenhuma o liberar. Com outra ferramenta, a conta serve para ela: entra, e só a Academy fica fechada
export const alunoInativo = user => ehAluno(user) && user.ferramentas.length === 1 && temAlunos() && !db.prepare('SELECT 1 FROM membros_alunos WHERE aluno_id = ? AND ativo = 1').get(user.id);

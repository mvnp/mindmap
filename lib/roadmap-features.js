// Painel de funcionalidades do Roadmap: mesmo funcionamento do painel do Mindmap (lib/db.js), em tabela própria (criada em lib/roadmap.js).
import { db, tx, HttpError } from './db.js';
import './roadmap.js';
import { FEITAS, IDEIAS_1 } from './roadmap-funcionalidades.js';
import { IDEIAS_2 } from './roadmap-funcionalidades-2.js';

const COMPLEXIDADE = { B: 'Baixa', M: 'Média', A: 'Alta' };
const explicacao = ([titulo, descricao, importancia, c, ajuda]) => [
  `Funcionalidade: ${titulo}`,
  'Onde: Roadmap (gerador de roteiros)',
  `O que é: ${descricao}`,
  `Como ajuda: ${ajuda}`,
  `Nível de complexidade: ${COMPLEXIDADE[c]}`,
  `Grau de importância: ${importancia} de 10`,
].join('\n');

// insere só as que ainda não existem (por título); nunca altera o que já está gravado.
// Roda no primeiro uso, e não ao carregar o módulo: no build, vários processos carregam este arquivo ao mesmo tempo e disputariam o banco.
let pronto = false;
function seed() {
  if (pronto) return;
  const tem = new Set(db.prepare('SELECT titulo FROM roadmap_funcionalidades').all().map(f => f.titulo));
  const novas = [...FEITAS.map(f => [f, 1]), ...[...IDEIAS_1, ...IDEIAS_2].map(f => [f, 0])].filter(([f]) => !tem.has(f[0]));
  if (novas.length) {
    const ins = db.prepare('INSERT OR IGNORE INTO roadmap_funcionalidades (titulo, descricao, importancia, checked, explicacao_ia) VALUES (?,?,?,?,?)');
    tx(() => { for (const [f, feita] of novas) ins.run(f[0], f[1], f[2], feita, explicacao(f)); });
  }
  pronto = true;
}

export function listRoadmapFeatures() {
  seed();
  return db.prepare('SELECT id, titulo, descricao, importancia, checked, explicacao_ia FROM roadmap_funcionalidades ORDER BY importancia DESC, id').all()
    .map(f => ({ ...f, checked: !!f.checked }));
}

export function setRoadmapFeatureChecked(id, checked) {
  if (!db.prepare('UPDATE roadmap_funcionalidades SET checked = ? WHERE id = ?').run(checked ? 1 : 0, id).changes) throw new HttpError(404, 'funcionalidade não encontrada');
}

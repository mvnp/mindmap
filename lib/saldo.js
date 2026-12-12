// Saldo de IA (somente master): quanto resta em cada provedor = saldo informado + lançamentos − custo dos prompts da tabela ai_usage.
import { db } from './db.js';
import { AuthError } from './auth.js';

// tipo 'saldo': o valor que havia na conta em "desde"; a conta recomeça dele, e só o que veio depois é somado ou descontado. Vale o último informado.
// tipo 'lancamento': recarga (+) ou gasto feito fora do sistema (−)
db.exec(`CREATE TABLE IF NOT EXISTS ai_saldos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    provedor TEXT NOT NULL CHECK (provedor IN ('claude', 'codex')),
    tipo TEXT NOT NULL CHECK (tipo IN ('saldo', 'lancamento')),
    valor_usd REAL NOT NULL,
    observacao TEXT NOT NULL DEFAULT '',
    desde TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    criado_por INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

const bad = msg => new AuthError(400, msg);
const PROVEDORES = [['claude', 'Claude'], ['codex', 'Codex']], MAX = 1e6;
const provedorDe = model => (/^(gpt|codex|o\d)/i.test(model) ? 'codex' : 'claude');
const baseDe = p => db.prepare("SELECT * FROM ai_saldos WHERE provedor = ? AND tipo = 'saldo' ORDER BY id DESC LIMIT 1").get(p);
// prompts do provedor desde o saldo informado, somados por pessoa e modelo. Sem saldo informado, todos
const consumo = (p, base) => db.prepare(`SELECT u.user_id, u.model, us.nome || ' ' || us.sobrenome AS nome, COUNT(*) AS prompts, SUM(u.cost_usd) AS custo
    FROM ai_usage u JOIN users us ON us.id = u.user_id WHERE u.created_at >= ? GROUP BY u.user_id, u.model ORDER BY custo DESC`)
  .all(base?.desde || '').filter(r => provedorDe(r.model) === p);
const soma = (l, k) => l.reduce((t, r) => t + r[k], 0);

function doProvedor([id, nome]) {
  const base = baseDe(id), detalhes = consumo(id, base), gasto = soma(detalhes, 'custo');
  const lancamentos = base ? db.prepare("SELECT COALESCE(SUM(valor_usd), 0) AS v FROM ai_saldos WHERE provedor = ? AND tipo = 'lancamento' AND (desde > ? OR (desde = ? AND id > ?))").get(id, base.desde, base.desde, base.id).v : 0;
  return { id, nome, inicial: base?.valor_usd ?? null, desde: base?.desde ?? null, lancamentos, gasto, prompts: soma(detalhes, 'prompts'), restante: base ? base.valor_usd + lancamentos - gasto : null, detalhes };
}

// restante: null enquanto nenhum saldo foi informado
export function resumo() {
  const provedores = PROVEDORES.map(doProvedor), com = provedores.filter(p => p.restante !== null);
  const historico = db.prepare(`SELECT s.id, s.provedor, s.tipo, s.valor_usd, s.observacao, s.desde, u.nome AS por FROM ai_saldos s LEFT JOIN users u ON u.id = s.criado_por ORDER BY s.id DESC LIMIT 200`).all();
  return { provedores, restante: com.length ? soma(com, 'restante') : null, historico };
}

// b: { provedor, tipo, valor (US$; negativo só em lançamento), observacao?, desde? (ISO, só em saldo; vazio = agora) }
export function addSaldo(me, b) {
  const provedor = String(b.provedor), tipo = String(b.tipo), valor = typeof b.valor === 'number' ? Math.round(b.valor * 100) / 100 : NaN;
  if (!PROVEDORES.some(([id]) => id === provedor)) throw bad('Provedor inválido');
  if (tipo !== 'saldo' && tipo !== 'lancamento') throw bad('Tipo inválido');
  if (!Number.isFinite(valor) || Math.abs(valor) > MAX) throw bad('Informe um valor em dólares');
  if (tipo === 'lancamento' && !valor) throw bad('O valor precisa ser maior que zero');
  if (tipo === 'saldo' && valor < 0) throw bad('O saldo não pode ser negativo');
  if (tipo === 'lancamento' && !baseDe(provedor)) throw bad('Informe o saldo inicial antes de lançar recargas ou gastos');
  const d = tipo === 'saldo' && b.desde ? new Date(b.desde) : new Date();
  if (Number.isNaN(d.getTime())) throw bad('Data inválida');
  if (d.getTime() > Date.now() + 60000) throw bad('A data não pode estar no futuro');
  db.prepare('INSERT INTO ai_saldos (provedor, tipo, valor_usd, observacao, desde, criado_por) VALUES (?,?,?,?,?,?)')
    .run(provedor, tipo, valor, String(b.observacao ?? '').trim().slice(0, 200), d.toISOString().slice(0, 19).replace('T', ' '), me.id);
  return resumo();
}

export function removeSaldo(id) {
  if (!Number(db.prepare('DELETE FROM ai_saldos WHERE id = ?').run(Number(id)).changes)) throw new AuthError(404, 'Lançamento não encontrado');
  return resumo();
}

// Excluir uma conta apaga os prompts dela: o que ela gastou vira um lançamento, senão o saldo subiria. Chamar antes da exclusão, na mesma transação
export function guardarConsumo(u) {
  for (const [id] of PROVEDORES) {
    const base = baseDe(id); if (!base) continue;
    const gasto = soma(consumo(id, base).filter(r => r.user_id === u.id), 'custo');
    if (gasto > 0) db.prepare("INSERT INTO ai_saldos (provedor, tipo, valor_usd, observacao) VALUES (?, 'lancamento', ?, ?)").run(id, -gasto, `Prompts de ${u.nome} ${u.sobrenome} (conta excluída)`);
  }
}

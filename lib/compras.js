// Compras: quem comprou, o quê, quando, por quanto e até quando vale. Confirmar uma compra libera o acesso; cancelar tira o que veio dela.
// Produto da Academy libera os cursos (membros_matriculas); produto do Catalog libera uma ferramenta (compradasDe, em lib/acessos.js, lido a cada acesso).
// Registra quem administra a Academy que vendeu ou, nos produtos do Catalog, o master.
import { db, tx } from './db.js';
import { AuthError, findUserByEmail } from './auth.js';
import './acessos.js';
import { bad, linha, link, missing, um } from './membros.js';
import { areaPedida, gere, vincular, vinculado } from './membros-areas.js';
import { caracteristicasDe, cursosDe } from './membros-produtos.js';
import { agoraBR, centavosDe, hoje, precoDe, tipoDe } from './membros-core.js';

const TETO = 100_000_000;
const ver = c => ({
  ...c, ativo: !!c.ativo, vencida: !!c.validade && c.validade < hoje(),
  caracteristicas: db.prepare('SELECT nome, valor FROM compra_caracteristicas WHERE compra_id = ? ORDER BY ordem, id').all(c.id),
  cursos: db.prepare('SELECT curso_id AS id, titulo FROM compra_cursos WHERE compra_id = ? ORDER BY id').all(c.id),
});
const daCompra = (user, id) => { const c = db.prepare('SELECT * FROM compras WHERE id = ?').get(Number(id)); if (!c || !gere(user, c.area_id)) throw missing(); return c; };

// filtro: { area?, aluno? }. Sem área, só o master: tudo
export function listCompras(user, { area, aluno } = {}) {
  const a = area || !user.master ? areaPedida(user, area) : null, onde = [a && ['area_id = ?', a], aluno && ['user_id = ?', Number(aluno)]].filter(Boolean);
  return db.prepare(`SELECT * FROM compras ${onde.length ? `WHERE ${onde.map(o => o[0]).join(' AND ')}` : ''} ORDER BY comprado_em DESC, id DESC`).all(...onde.map(o => o[1])).map(ver);
}

/* ---------- o acesso aos cursos. Datas: AAAA-MM-DD, '' = vitalício ---------- */
const melhor = l => (l.includes('') ? '' : [...l].sort().at(-1));
// tudo o que dá direito ao curso: as compras ativas e o que a pessoa já tinha antes delas
const direitos = (uid, curso) => db.prepare('SELECT k.antes, c.validade, c.ativo FROM compra_cursos k JOIN compras c ON c.id = k.compra_id WHERE c.user_id = ? AND k.curso_id = ?').all(uid, curso)
  .flatMap(r => [...(r.ativo ? [r.validade ?? ''] : []), ...(r.antes !== null ? [r.antes] : [])]);
function recalcular(uid, compra) {
  for (const { curso_id: c } of db.prepare('SELECT curso_id FROM compra_cursos WHERE compra_id = ? AND curso_id IS NOT NULL').all(compra)) {
    const l = direitos(uid, c);
    if (!l.length) { db.prepare('DELETE FROM membros_matriculas WHERE user_id = ? AND curso_id = ?').run(uid, c); continue; }
    db.prepare('INSERT INTO membros_matriculas (user_id, curso_id, expira_em) VALUES (?,?,?) ON CONFLICT (user_id, curso_id) DO UPDATE SET expira_em = excluded.expira_em').run(uid, c, melhor(l) || null);
  }
}
// quem compra entra: o cadastro na Academy fica ativo. Dentro da transação
const liberar = (area, uid) => { vincular(area, uid); db.prepare('UPDATE membros_alunos SET ativo = 1 WHERE area_id = ? AND aluno_id = ?').run(area, uid); };

const dia = (v, nome) => { const t = String(v ?? '').trim(); if (!t) return null; if (!/^\d{4}-\d{2}-\d{2}$/.test(t) || Number.isNaN(Date.parse(t)) || new Date(t).toISOString().slice(0, 10) !== t) throw bad(`${nome}: data inválida`); return t; };
const dinheiro = v => { const c = centavosDe(v); if (c === null || c > TETO) throw bad('Valor: informe um valor em reais, como 497,00'); return c; };
function momento(v) {
  if (!v) return agoraBR();
  const t = String(v).slice(0, 16), d = new Date(`${t}:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(t) || Number.isNaN(+d) || d.toISOString().slice(0, 16) !== t) throw bad('Data da compra inválida');
  if (t > agoraBR()) throw bad('A data da compra não pode ser no futuro');
  return t;
}
const semRepetir = (transacao, produto, menos = 0) => { if (transacao && db.prepare('SELECT 1 FROM compras WHERE transacao = ? AND produto_id = ? AND id != ?').get(transacao, produto, menos)) throw new AuthError(409, `A compra de código “${transacao}” já está registrada para este produto`); };

// b: { produto, aluno (id) ou email, comprado_em?, validade?, valor?, checkout?, transacao? }. O que não vier sai do produto: preço de agora, prazo de acesso e link do checkout
export function registrar(user, b) {
  const p = um('produto', b.produto); if (!p || !gere(user, p.area_id)) throw missing();
  const u = b.aluno ? db.prepare('SELECT * FROM users WHERE id = ?').get(Number(b.aluno)) : findUserByEmail(b.email ?? '');
  const academy = p.sistema === 'membros', cursos = academy ? cursosDe(p.id) : [];
  // o professor só registra para quem já está na Academy dele: o e-mail de outra pessoa não revela se ela tem conta
  if (!u || (!user.master && !db.prepare('SELECT 1 FROM membros_alunos WHERE area_id = ? AND aluno_id = ?').get(p.area_id, u.id))) throw bad(user.master ? 'Não há conta com este e-mail. Cadastre a pessoa antes.' : 'Cadastre a pessoa em Alunos antes de registrar a compra');
  if (u.master) throw bad('O master já acessa tudo');
  if (academy && vinculado(u.id, p.area_id)) throw bad('Esta pessoa já administra esta Academy');
  if (academy && !cursos.length) throw bad('Este produto não libera nenhum curso. Edite o produto antes.');
  const o = {
    user_id: u.id, comprador: `${u.nome} ${u.sobrenome}`.trim(), email: u.email, produto_id: p.id, produto: p.titulo, area_id: p.area_id, sistema: p.sistema, tipo: tipoDe(p.sistema), comprado_em: momento(b.comprado_em),
    validade: b.validade === undefined ? (p.acesso_dias ? hoje(p.acesso_dias) : null) : dia(b.validade, 'Validade'), valor: b.valor === undefined ? precoDe(p).final : dinheiro(b.valor),
    checkout: b.checkout === undefined ? p.checkout : link(b.checkout, 'Link do checkout'), transacao: linha(b.transacao, 120, 'Código da compra'), registrado_por: user.id,
  };
  semRepetir(o.transacao, p.id);
  const k = Object.keys(o);
  return tx(() => {
    const id = Number(db.prepare(`INSERT INTO compras (${k.join(', ')}) VALUES (${k.map(() => '?').join(',')})`).run(...k.map(c => o[c])).lastInsertRowid);
    caracteristicasDe(p.id).forEach((x, i) => db.prepare('INSERT INTO compra_caracteristicas (compra_id, nome, valor, ordem) VALUES (?,?,?,?)').run(id, x.nome, x.valor, i));
    for (const c of cursos) {
      const m = db.prepare('SELECT expira_em FROM membros_matriculas WHERE user_id = ? AND curso_id = ?').get(u.id, c), tinha = m && (m.expira_em ?? ''), ja = direitos(u.id, c);
      // liberado à mão, e não por outra compra: é o que fica se esta for cancelada
      const antes = m && !(ja.length && melhor(ja) === tinha) ? tinha : null;
      db.prepare('INSERT INTO compra_cursos (compra_id, curso_id, titulo, antes) VALUES (?,?,?,?)').run(id, c, um('curso', c).titulo, antes);
    }
    if (academy) {
      liberar(p.area_id, u.id); recalcular(u.id, id);
      const f = String(u.ferramentas).split(',').filter(Boolean); if (!f.includes('membros')) db.prepare('UPDATE users SET ferramentas = ? WHERE id = ?').run([...f, 'membros'].join(','), u.id);
    }
    return ver(db.prepare('SELECT * FROM compras WHERE id = ?').get(id));
  });
}

// só muda o que veio: { ativo?, validade?, valor?, transacao? }. Cancelar ou mudar a validade refaz o acesso
export function editCompra(user, id, b) {
  const c = daCompra(user, id), s = {};
  if (b.ativo !== undefined) s.ativo = b.ativo ? 1 : 0;
  if (b.validade !== undefined) s.validade = dia(b.validade, 'Validade');
  if (b.valor !== undefined) s.valor = dinheiro(b.valor);
  if (b.transacao !== undefined) { s.transacao = linha(b.transacao, 120, 'Código da compra'); semRepetir(s.transacao, c.produto_id, c.id); }
  const k = Object.keys(s); if (!k.length) throw bad('nada para mudar');
  return tx(() => {
    db.prepare(`UPDATE compras SET ${k.map(x => `${x} = ?`).join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(...k.map(x => s[x]), c.id);
    if (c.user_id && c.sistema === 'membros' && (s.ativo !== undefined || s.validade !== undefined)) {
      // retirada da Academy depois da compra: reativar traz a pessoa de volta
      if (s.ativo === 1 && c.area_id) liberar(c.area_id, c.user_id);
      recalcular(c.user_id, c.id);
    }
    return ver(db.prepare('SELECT * FROM compras WHERE id = ?').get(c.id));
  });
}

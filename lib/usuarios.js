// Gestão de usuários (somente master): listar, criar, editar, bloquear e excluir, e escolher as ferramentas de cada um.
import { db, tx, createStarterProjects } from './db.js';
import { AuthError, createUser, destroyUserSessions, publicUser, setPassword, validatePassword, validateProfile } from './auth.js';
import { removeProjectFiles } from './conteudo.js';
import { removeItemFiles } from './roadmap.js';
import { removeCardFiles } from './kanban.js';
import { matriculasDe, prazosDe, setMatriculas } from './membros.js';
import { herdar, rebaixar, vincularPadrao } from './membros-areas.js';
import { apagarDe } from './membros-comentarios.js';
import { removePageFiles } from './landing.js';
import { guardarConsumo } from './saldo.js';
import { TODAS, arrumar, ferramentasDe } from './ferramentas.js';
import { compradasDe } from './acessos.js';

const bad = msg => new AuthError(400, msg);
const SELECT = `SELECT u.*, (SELECT COUNT(*) FROM projects p WHERE p.user_id = u.id) AS mapas, (SELECT COUNT(*) FROM roadmap_projetos r WHERE r.user_id = u.id) AS roadmaps,
  (SELECT COUNT(*) FROM kanban_quadros k WHERE k.user_id = u.id) AS quadros, (SELECT COUNT(*) FROM landing_paginas l WHERE l.user_id = u.id) AS paginas,
  (SELECT COUNT(*) FROM membros_cursos c JOIN membros_projetos p ON p.id = c.pai_id WHERE p.area_id IN (SELECT area_id FROM membros_area_usuarios GROUP BY area_id HAVING COUNT(*) = 1 AND MAX(user_id) = u.id)) AS ensina,
  EXISTS (SELECT 1 FROM smtp_usuarios s WHERE s.user_id = u.id) AS smtp_proprio FROM users u`;
// ativo: o aluno está liberado em alguma Academy; nulo = não é aluno de nenhuma
const ativoDe = id => { const l = db.prepare('SELECT ativo FROM membros_alunos WHERE aluno_id = ?').all(id); return l.length ? l.some(a => a.ativo) : null; };
// ferramentas: só as marcadas na conta. As que vêm de compra vão à parte, para salvar o formulário não as tornar permanentes
const ver = r => ({ ...publicUser(r), ferramentas: ferramentasDe(r), compradas: r.master ? [] : compradasDe(r.id), whatsapp: r.whatsapp, aniversario: r.aniversario, ativo: ativoDe(r.id), bloqueado: !!r.bloqueado, created_at: r.created_at, mapas: r.mapas, roadmaps: r.roadmaps, quadros: r.quadros, paginas: r.paginas, ensina: r.ensina, cursos: matriculasDe(r.id), prazos: prazosDe(r.id), smtp: !!r.smtp_sistema, smtpProprio: !!r.smtp_proprio });

export const listUsers = () => db.prepare(`${SELECT} ORDER BY u.nome COLLATE NOCASE, u.sobrenome COLLATE NOCASE, u.id`).all().map(ver);
const um = id => { const r = db.prepare(`${SELECT} WHERE u.id = ?`).get(Number(id)); if (!r) throw new AuthError(404, 'Usuário não encontrado'); return r; };

// lista recebida do formulário → texto da coluna. O master acessa tudo, então a escolha não se aplica a ele
function escolha(v, master) {
  if (master) return TODAS.join(',');
  if (!Array.isArray(v) || v.some(x => !TODAS.includes(x))) throw bad('Ferramenta inválida');
  if (!v.length) throw bad('Escolha ao menos uma ferramenta. Para impedir a entrada, bloqueie o usuário.');
  return arrumar(v).join(',');
}
// senha em branco = null (não troca)
function novaSenha(b) {
  const s = String(b.senha ?? ''), c = String(b.confirmar ?? '');
  if (!s.trim() && !c.trim()) return null;
  if (s !== c) throw bad('As senhas não conferem');
  return validatePassword(s);
}

// libera ou desativa o aluno em todas as Academies dele, só quando a escolha mudou: salvar outra coisa não mexe no que cada professor decidiu. As que entraram agora seguem a escolha
function setAtivo(id, ativo, era, tinha) {
  if (typeof ativo !== 'boolean') return;
  for (const a of db.prepare('SELECT area_id FROM membros_alunos WHERE aluno_id = ?').all(id)) if (ativo !== era || !tinha.includes(a.area_id)) db.prepare('UPDATE membros_alunos SET ativo = ? WHERE aluno_id = ? AND area_id = ?').run(ativo ? 1 : 0, id, a.area_id);
}
const areasDoAluno = id => db.prepare('SELECT area_id FROM membros_alunos WHERE aluno_id = ?').all(id).map(a => a.area_id);

// b: { nome, sobrenome, email, telefone?, whatsapp?, aniversario?, ativo? (aluno liberado; sem dizer, nasce inativo), senha, confirmar, ferramentas, cursos? (matrículas do aluno: ids ou { id, ate }), master?, bloqueado?, smtp? (usa o SMTP do sistema; sem dizer, vale a opção das contas novas) }. A conta já nasce com o e-mail confirmado. me = quem cadastra
export function addUser(b, me) {
  const perfil = validateProfile(b, { telefoneOpcional: true }), senha = novaSenha(b), master = !!b.master, ferramentas = escolha(b.ferramentas, master);
  if (!senha) throw bad('Informe a senha');
  return tx(() => {
    const id = createUser({ ...perfil, senha, verificado: true, master, ferramentas, bloqueado: !!b.bloqueado, smtp: typeof b.smtp === 'boolean' ? b.smtp : undefined });
    if (ferramentas.includes('mindmap')) createStarterProjects(id);
    if (b.cursos !== undefined) setMatriculas(id, b.cursos);
    vincularPadrao(id, me?.id); setAtivo(id, b.ativo, null, []);
    return ver(um(id));
  });
}

// só muda o que foi enviado: { bloqueado } sozinho bloqueia ou desbloqueia; com "nome", vale o formulário inteiro. me = o master que está editando
export function editUser(me, id, b, sessao) {
  const u = um(id), eu = u.id === me.id, sets = {};
  if (b.bloqueado !== undefined) sets.bloqueado = b.bloqueado ? 1 : 0;
  if (typeof b.smtp === 'boolean') sets.smtp_sistema = b.smtp ? 1 : 0;
  if (b.master !== undefined) sets.master = b.master ? 1 : 0;
  // quem edita é sempre um master ativo: não podendo tirar o próprio acesso, sempre sobra um
  if (eu && (sets.bloqueado === 1 || sets.master === 0)) throw bad('Você não pode bloquear nem tirar o perfil master da sua própria conta');
  if (b.nome !== undefined) Object.assign(sets, validateProfile(b, { telefoneOpcional: true }));
  if (b.ferramentas !== undefined || sets.master !== undefined) sets.ferramentas = escolha(b.ferramentas, sets.master ?? u.master);
  if (b.verificado) sets.verificado = 1;
  const senha = novaSenha(b), k = Object.keys(sets), era = ativoDe(u.id), tinha = areasDoAluno(u.id);
  try {
    tx(() => {
      if (k.length) db.prepare(`UPDATE users SET ${k.map(c => `${c} = ?`).join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(...k.map(c => sets[c]), u.id);
      if (b.cursos !== undefined) setMatriculas(u.id, b.cursos);
      if (sets.ferramentas) { rebaixar(u.id); vincularPadrao(u.id, me.id); }
      setAtivo(u.id, b.ativo, era, tinha);
      if (senha) setPassword(u.id, senha);
      if (senha || sets.bloqueado) destroyUserSessions(u.id, eu ? sessao : null);   // quem trocou a própria senha continua nesta sessão
      // links de senha e de confirmação já enviados deixam de valer
      if (senha || (sets.email && sets.email !== u.email.toLowerCase())) db.prepare('DELETE FROM auth_tokens WHERE user_id = ?').run(u.id);
    });
  } catch (e) { if (/UNIQUE/.test(e.message)) throw new AuthError(409, 'E-mail já cadastrado'); throw e; }
  return ver(um(u.id));
}

// apaga a conta com tudo o que é dela (mapas, roadmaps, quadros, landing pages com os contatos e, na Academy, matrículas, progresso e comentários), inclusive os arquivos anexados.
// A Academy que só ela administrava passa para quem excluiu, com cursos, produtos e alunos: quem comprou não perde o acesso
export function removeUser(me, id) {
  const u = um(id); if (u.id === me.id) throw bad('Você não pode excluir a sua própria conta');
  const ids = sql => db.prepare(sql).all(u.id).map(r => r.id);
  const mapas = ids('SELECT id FROM projects WHERE user_id = ?'), itens = ids('SELECT i.id FROM roadmap_itens i JOIN roadmap_projetos p ON p.id = i.projeto_id WHERE p.user_id = ?'),
    cards = ids('SELECT c.id FROM kanban_cards c JOIN kanban_quadros q ON q.id = c.quadro_id WHERE q.user_id = ?'), paginas = ids('SELECT id FROM landing_paginas WHERE user_id = ?');
  const limpar = tx(() => { guardarConsumo(u); herdar(u.id, me.id); const f = apagarDe(u.id); db.prepare('DELETE FROM users WHERE id = ?').run(u.id); return f; });
  mapas.forEach(removeProjectFiles); itens.forEach(removeItemFiles); cards.forEach(removeCardFiles); paginas.forEach(removePageFiles); limpar();
}

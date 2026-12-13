// Os alunos de uma Academy: quem administra cadastra pelo e-mail, libera os cursos dela e retira. Nunca vê nem muda o que é de outra Academy.
import crypto from 'node:crypto';
import { db, tx } from './db.js';
import { AuthError, createAuthToken, createUser, findUserByEmail, rateLimit, validateProfile } from './auth.js';
import { linkMail, sendMail } from './mailer.js';
import { areaDe, areaPedida, vinculado, vincular } from './membros-areas.js';
import { desligar, matriculasDe, missing, prazosDe, setMatriculas } from './membros.js';

const bad = msg => new AuthError(400, msg);
const CAMPOS = 'SELECT u.id, u.nome, u.sobrenome, u.email, u.verificado, a.created_at AS desde FROM membros_alunos a JOIN users u ON u.id = a.aluno_id WHERE a.area_id = ?';
const ver = (area, u) => ({ id: u.id, nome: `${u.nome} ${u.sobrenome}`.trim(), email: u.email, pendente: !u.verificado, desde: u.desde, cursos: matriculasDe(u.id, area), prazos: prazosDe(u.id, area) });
const umAluno = (area, id) => { const u = db.prepare(`${CAMPOS} AND u.id = ?`).get(area, Number(id)); if (!u) throw missing(); return u; };

export function listAlunos(user, pedida) {
  const area = areaPedida(user, pedida);
  return db.prepare(`${CAMPOS} ORDER BY u.nome COLLATE NOCASE, u.sobrenome COLLATE NOCASE, u.id`).all(area).map(u => ver(area, u));
}

// O professor nunca define nem vê a senha: a conta pode ser aluna de outros também. Quem cria é a pessoa, pelo link que chega no e-mail dela
async function convidar(area, u, url) {
  const token = createAuthToken(u.id, 'redefinicao', 7 * 24 * 3600), { nome } = areaDe(area);
  return !!await sendMail({ to: u.email, subject: `Seu acesso a ${nome}`, ...linkMail({
    titulo: `Olá, ${u.nome}! Seu acesso está pronto`, texto: `Você agora é aluno(a) de ${nome}. Crie a sua senha para entrar com este e-mail. O link vale por 7 dias.`,
    botao: 'Criar minha senha', link: `${url}/redefinir-senha?token=${token}` }) });
}

// b: { area?, email, nome, sobrenome, cursos: [{ id, ate }] }. Quem já tem conta só ganha os cursos: nome e senha continuam como estão
export async function addAluno(user, b, url) {
  const area = areaPedida(user, b.area); rateLimit(`mb-aluno:${user.id}`, 200, 3600);
  const antes = findUserByEmail(b.email ?? '');
  if (antes && vinculado(antes.id, area)) throw bad('Esta pessoa já administra esta Academy');
  if (antes && db.prepare('SELECT 1 FROM membros_alunos WHERE area_id = ? AND aluno_id = ?').get(area, antes.id)) throw new AuthError(409, 'Esta pessoa já é aluna desta Academy. Use Editar para mudar os cursos dela.');
  const perfil = antes ? null : validateProfile(b, { telefoneOpcional: true });
  const id = tx(() => {
    const uid = antes?.id ?? createUser({ ...perfil, senha: crypto.randomBytes(24).toString('hex'), verificado: false, ferramentas: 'membros' });
    const f = String(antes?.ferramentas ?? 'membros').split(',').filter(Boolean);
    if (!f.includes('membros')) db.prepare('UPDATE users SET ferramentas = ? WHERE id = ?').run([...f, 'membros'].join(','), uid);
    vincular(area, uid); setMatriculas(uid, b.cursos ?? [], area);
    return uid;
  });
  const u = umAluno(area, id);
  return { aluno: ver(area, u), existia: !!antes, convite: u.verificado ? null : await convidar(area, u, url) };
}
export function editAluno(user, id, b) {
  const area = areaPedida(user, b.area), u = umAluno(area, id);
  tx(() => setMatriculas(u.id, b.cursos, area));
  return ver(area, u);
}
// a conta, o progresso e os cursos de outras Academies continuam
export function removeAluno(user, id, pedida) {
  const area = areaPedida(user, pedida), u = umAluno(area, id);
  tx(() => desligar(area, u.id));
}
export async function reenviar(user, id, pedida, url) {
  const area = areaPedida(user, pedida), u = umAluno(area, id); if (u.verificado) throw bad('Esta pessoa já criou a senha dela');
  rateLimit(`mb-convite:${area}:${u.id}`, 3, 3600);
  return { convite: await convidar(area, u, url) };
}

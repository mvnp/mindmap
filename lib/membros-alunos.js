// Os alunos de uma Academy: quem administra cadastra pelo e-mail, libera a entrada (ativo) e os cursos dela e retira. Nunca vê nem muda o que é de outra Academy.
import crypto from 'node:crypto';
import { db, tx } from './db.js';
import { AuthError, createAuthToken, createUser, findUserByEmail, rateLimit, validatePassword, validateProfile } from './auth.js';
import { linkMail, sendMail } from './mailer.js';
import { envioDe } from './smtp.js';
import { areaDe, areaPedida, vinculado, vincular } from './membros-areas.js';
import { registrar } from './compras.js';
import { desligar, matriculasDe, missing, prazosDe, setMatriculas } from './membros.js';

const bad = msg => new AuthError(400, msg);
const CAMPOS = 'SELECT u.id, u.nome, u.sobrenome, u.email, u.telefone, u.whatsapp, u.aniversario, u.verificado, u.master, u.ferramentas, a.ativo, a.created_at AS desde FROM membros_alunos a JOIN users u ON u.id = a.aluno_id WHERE a.area_id = ?';
// A conta é só daqui: a pessoa não usa outra ferramenta nem é aluna de outra Academy. Só então o professor vê e muda os dados dela; numa conta dividida, vê o nome e o e-mail
const soDaqui = (area, u) => !u.master && u.ferramentas === 'membros' && !db.prepare('SELECT 1 FROM membros_alunos WHERE aluno_id = ? AND area_id != ?').get(u.id, area);
const ver = (area, u) => ({ id: u.id, nome: `${u.nome} ${u.sobrenome}`.trim(), email: u.email, ativo: !!u.ativo, pendente: !u.verificado, desde: u.desde,
  dados: soDaqui(area, u) ? { nome: u.nome, sobrenome: u.sobrenome, telefone: u.telefone || '', whatsapp: u.whatsapp || '', aniversario: u.aniversario || '' } : null,
  compras: db.prepare('SELECT COUNT(*) AS n FROM compras WHERE user_id = ? AND area_id = ?').get(u.id, area).n, cursos: matriculasDe(u.id, area), prazos: prazosDe(u.id, area) });
const umAluno = (area, id) => { const u = db.prepare(`${CAMPOS} AND u.id = ?`).get(area, Number(id)); if (!u) throw missing(); return u; };

export function listAlunos(user, pedida) {
  const area = areaPedida(user, pedida);
  return db.prepare(`${CAMPOS} ORDER BY u.nome COLLATE NOCASE, u.sobrenome COLLATE NOCASE, u.id`).all(area).map(u => ver(area, u));
}

// Sem senha inicial, quem cria é a pessoa, pelo link que chega no e-mail dela. O professor só define a senha ao criar a conta: depois, nunca a vê nem troca, porque a conta pode ser aluna de outros também
// Pelo SMTP do próprio professor não vai o link que cria a senha, e sim o da página que o pede: o dono do servidor de e-mail poderia abri-lo e entrar na conta da pessoa
// devolve { convite: saiu ou não, semEnvio: a conta de quem convida não envia e-mails }
async function convidar(user, area, u, url) {
  const espera = u.ativo ? '' : ' O acesso às aulas abre assim que o seu cadastro for liberado.';
  const envio = envioDe(user.id), { nome } = areaDe(area); if (!envio) return { convite: false, semEnvio: true };
  const proprio = envio.origem === 'proprio' && !user.master;
  const link = proprio ? `${url}/recuperar-senha?email=${encodeURIComponent(u.email)}` : `${url}/redefinir-senha?token=${createAuthToken(u.id, 'redefinicao', 7 * 24 * 3600)}`;
  return { convite: !!await sendMail({ de: user.id, to: u.email, subject: u.ativo ? `Seu acesso a ${nome}` : `Seu cadastro em ${nome}`, ...linkMail({
    titulo: `Olá, ${u.nome}! ${u.ativo ? 'Seu acesso está pronto' : 'Seu cadastro foi feito'}`, texto: `Você agora é aluno(a) de ${nome}. Crie a sua senha para entrar com este e-mail. ${proprio ? 'Na página que abre, peça o link de criação da senha: ele chega em seguida, em outra mensagem.' : 'O link vale por 7 dias.'}${espera}`,
    botao: 'Criar minha senha', link }) }) };
}

const semCompra = p => p == null || p === '';
// b: { area?, email, nome, sobrenome, telefone?, whatsapp?, aniversario?, senha? (só em conta nova), ativo? (libera a entrada; nasce inativo), cursos: [{ id, ate }], produto? (o que comprou: registra a compra, que já libera) }.
// Quem já tem conta só ganha os cursos: os dados e a senha continuam como estão
export async function addAluno(user, b, url) {
  const area = areaPedida(user, b.area); rateLimit(`mb-aluno:${user.id}`, 200, 3600);
  const antes = findUserByEmail(b.email ?? '');
  if (antes && vinculado(antes.id, area)) throw bad('Esta pessoa já administra esta Academy');
  if (antes && db.prepare('SELECT 1 FROM membros_alunos WHERE area_id = ? AND aluno_id = ?').get(area, antes.id)) throw new AuthError(409, 'Esta pessoa já é aluna desta Academy. Use Editar para mudar os cursos dela.');
  const perfil = antes ? null : validateProfile(b, { telefoneOpcional: true });
  const senha = !antes && String(b.senha ?? '').trim() ? validatePassword(b.senha) : null;
  const id = tx(() => {
    const uid = antes?.id ?? createUser({ ...perfil, senha: senha ?? crypto.randomBytes(24).toString('hex'), verificado: !!senha, ferramentas: 'membros' });
    const f = String(antes?.ferramentas ?? 'membros').split(',').filter(Boolean);
    if (!f.includes('membros')) db.prepare('UPDATE users SET ferramentas = ? WHERE id = ?').run([...f, 'membros'].join(','), uid);
    vincular(area, uid, b.ativo); setMatriculas(uid, b.cursos ?? [], area);
    if (!semCompra(b.produto)) registrar(user, { produto: b.produto, aluno: uid });
    return uid;
  });
  const u = umAluno(area, id);
  return { aluno: ver(area, u), existia: !!antes, ...(u.verificado ? { convite: null } : await convidar(user, area, u, url)) };
}
// só muda o que veio: { ativo } sozinho libera ou desativa · cursos · dados: { nome, sobrenome, telefone, whatsapp, aniversario }, só em conta que é só daqui. O e-mail, que é o login, só o master muda
export function editAluno(user, id, b) {
  const area = areaPedida(user, b.area), u = umAluno(area, id);
  if (b.dados && !soDaqui(area, u)) throw bad('Esta pessoa também usa a conta fora desta Academy: só ela ou o administrador muda os dados');
  const d = b.dados && validateProfile({ ...b.dados, email: u.email }, { telefoneOpcional: true });
  tx(() => {
    if (d) { const { email, ...c } = d, k = Object.keys(c); db.prepare(`UPDATE users SET ${k.map(x => `${x} = ?`).join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(...k.map(x => c[x]), u.id); }
    if (b.cursos !== undefined) setMatriculas(u.id, b.cursos, area);
    if (b.ativo !== undefined) db.prepare('UPDATE membros_alunos SET ativo = ? WHERE area_id = ? AND aluno_id = ?').run(b.ativo ? 1 : 0, area, u.id);
  });
  return ver(area, umAluno(area, u.id));
}
// a conta, o progresso e os cursos de outras Academies continuam
export function removeAluno(user, id, pedida) {
  const area = areaPedida(user, pedida), u = umAluno(area, id);
  tx(() => desligar(area, u.id));
}
export async function reenviar(user, id, pedida, url) {
  const area = areaPedida(user, pedida), u = umAluno(area, id); if (u.verificado) throw bad('Esta pessoa já criou a senha dela');
  rateLimit(`mb-convite:${area}:${u.id}`, 3, 3600);
  return convidar(user, area, u, url);
}

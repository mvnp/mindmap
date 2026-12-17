// Convites para mapas (projetos), quadros do Kanban e projetos do Roadmap: envio, consulta, cadastro pelo convite e aceite.
import crypto from 'node:crypto';
import { db, createStarterProjects } from './db.js';
import { AuthError, sha256, findUserByEmail, createUser, validateRegister, createAuthToken } from './auth.js';
import { sendMail, linkMail } from './mailer.js';
import { envioDe } from './smtp.js';
import './kanban.js';   // garante que as tabelas do Kanban (e do Roadmap, que ele importa) existam

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const INVITE_TTL = 7 * 24 * 3600;
const now = () => Math.floor(Date.now() / 1000);

// divide texto livre em e-mails (vírgula, ponto e vírgula, espaço ou quebra de linha)
export const parseEmails = v => [...new Set((Array.isArray(v) ? v.join(',') : String(v || '')).split(/[\s,;]+/).map(e => e.trim().toLowerCase()).filter(Boolean))];

// O que muda entre um mapa, um quadro e um projeto do Roadmap. `n` vai na frente do id nas notificações: cada tabela de convites tem ids próprios.
const TIPOS = {
  projeto: { n: '', rotulo: 'projeto', alvo: 'projects', nome: 'name', convites: 'project_invites', membros: 'project_members', fk: 'project_id', url: uuid => `/p/${uuid}` },
  quadro: { n: 'k', rotulo: 'quadro Kanban', alvo: 'kanban_quadros', nome: 'nome', convites: 'kanban_convites', membros: 'kanban_membros', fk: 'quadro_id', url: uuid => `/kanban?q=${uuid}` },
  roadmap: { n: 'r', rotulo: 'projeto do Roadmap', alvo: 'roadmap_projetos', nome: 'nome', convites: 'roadmap_convites', membros: 'roadmap_membros', fk: 'projeto_id', url: uuid => `/roadmap?u=${uuid}` },
};
const SELECT = t => `SELECT i.*, p.${t.nome} AS alvo_nome, p.uuid, u.nome AS inv_nome, u.sobrenome AS inv_sobrenome
  FROM ${t.convites} i JOIN ${t.alvo} p ON p.id = i.${t.fk} JOIN users u ON u.id = i.invited_by WHERE i.status = 'pendente' AND i.expires_at > ?`;

// project: { id, name, user_id } do mapa, do quadro ou do projeto do Roadmap
export async function createInvites({ tipo = 'projeto', project, inviter, emails, base }) {
  const t = TIPOS[tipo], enviados = [], ignorados = [], envia = !!envioDe(inviter.id);
  for (const email of emails.slice(0, 20)) {
    if (!EMAIL_RE.test(email) || email.length > 254) { ignorados.push({ email, motivo: 'e-mail inválido' }); continue; }
    if (email === String(inviter.email).toLowerCase()) { ignorados.push({ email, motivo: 'é o seu próprio e-mail' }); continue; }
    const u = findUserByEmail(email);
    if (u && (u.id === project.user_id || db.prepare(`SELECT 1 FROM ${t.membros} WHERE ${t.fk} = ? AND user_id = ?`).get(project.id, u.id))) {
      ignorados.push({ email, motivo: 'já tem acesso' }); continue;
    }
    db.prepare(`DELETE FROM ${t.convites} WHERE ${t.fk} = ? AND email = ? AND status = 'pendente'`).run(project.id, email);
    const token = crypto.randomBytes(32).toString('hex');
    db.prepare(`INSERT INTO ${t.convites} (${t.fk}, email, token_hash, invited_by, expires_at) VALUES (?,?,?,?,?)`)
      .run(project.id, email, sha256(token), inviter.id, now() + INVITE_TTL);
    const ok = await sendMail({ de: inviter.id, to: email, subject: `${inviter.nome} convidou você para um ${t.rotulo} no Mindmap`, ...linkMail({
      titulo: `Você foi convidado(a) para um ${t.rotulo}`,
      texto: `${inviter.nome} ${inviter.sobrenome} convidou você para acessar o ${t.rotulo} "${project.name}" no Mindmap (como leitor; o dono pode liberar a edição). O convite vale por 7 dias. Você também o encontra na caixa de notificações do painel.`,
      botao: 'Aceitar convite', link: `${base}/convite?token=${token}` }) });
    if (ok) enviados.push(email); else ignorados.push({ email, motivo: `${envia ? 'o e-mail não saiu' : 'a sua conta não envia e-mails. Configure o seu SMTP no ícone de envelope do menu'}${u ? '. O convite aparece nas notificações desta pessoa' : ''}` });
  }
  return { enviados, ignorados };
}

// convite pendente (de mapa ou de quadro) com este token; `t` diz de qual tipo ele é
function pendingInvite(token) {
  const hash = sha256(String(token || ''));
  for (const t of Object.values(TIPOS)) {
    const i = db.prepare(`${SELECT(t)} AND i.token_hash = ?`).get(now(), hash);
    if (i) return { ...i, t };
  }
  throw new AuthError(404, 'Convite inválido, expirado ou já utilizado');
}
const aceito = i => ({ uuid: i.uuid, tipo: Object.keys(TIPOS).find(k => TIPOS[k] === i.t), url: i.t.url(i.uuid) });

export function inviteInfo(token) {
  const i = pendingInvite(token);
  return { email: i.email, alvo: i.t.rotulo, projeto: i.alvo_nome, convidadoPor: `${i.inv_nome} ${i.inv_sobrenome}`, contaExistente: !!findUserByEmail(i.email) };
}

function addMember(i, userId) {
  db.prepare(`INSERT OR IGNORE INTO ${i.t.membros} (${i.t.fk}, user_id, papel) VALUES (?, ?, 'leitor')`).run(i[i.t.fk], userId);   // quem é convidado entra como LEITOR; o dono pode promover a editor
  db.prepare(`UPDATE ${i.t.convites} SET status = 'aceito', accepted_user_id = ? WHERE id = ?`).run(userId, i.id);
}

// Cadastro a partir do convite: e-mail fixo (o do convite), conta nasce NÃO verificada e recebe o link de confirmação.
export async function registerViaInvite(token, body, base) {
  const i = pendingInvite(token);
  if (findUserByEmail(i.email)) throw new AuthError(409, 'Já existe uma conta com este e-mail. Entre para aceitar o convite.');
  const v = validateRegister({ ...body, email: i.email });
  const id = createUser({ ...v, verificado: false, master: false });
  createStarterProjects(id);
  addMember(i, id);
  const vt = createAuthToken(id, 'verificacao', 7 * 24 * 3600);
  await sendMail({ to: v.email, subject: 'Confirme seu e-mail', ...linkMail({
    titulo: `Olá, ${v.nome}! Confirme seu e-mail`, texto: 'Seu cadastro foi criado. Clique no botão abaixo para confirmar o seu e-mail e poder entrar.',
    botao: 'Confirmar e-mail', link: `${base}/verificar?token=${vt}` }) });
}

// Usuário já cadastrado (logado) aceita o convite: o e-mail da conta precisa ser o do convite.
export function acceptInvite(token, user) {
  const i = pendingInvite(token);
  if (String(user.email).toLowerCase() !== String(i.email).toLowerCase()) throw new AuthError(403, `Este convite é para ${i.email}. Entre com essa conta.`);
  addMember(i, user.id);
  return aceito(i);
}

// ---- Caixa de notificações: convites pendentes endereçados ao e-mail da conta logada (não depende do e-mail enviado)
function ownInvite(id, user) {
  const [, n, num] = /^([a-z]?)(\d+)$/.exec(String(id)) || [], t = Object.values(TIPOS).find(x => x.n === n);
  const i = t && db.prepare(`${SELECT(t)} AND i.id = ? AND i.email = ?`).get(now(), Number(num), String(user.email));
  if (!i) throw new AuthError(404, 'Convite inválido, expirado ou já respondido');
  return { ...i, t };
}

export function listNotifications(user) {
  return Object.values(TIPOS).flatMap(t => db.prepare(`${SELECT(t)} AND i.email = ? AND i.invited_by != ?`).all(now(), String(user.email), user.id)
    .map(r => ({ id: t.n + r.id, alvo: t.rotulo, projeto: r.alvo_nome, uuid: r.uuid, convidadoPor: `${r.inv_nome} ${r.inv_sobrenome}`, papel: 'leitor', expira: r.expires_at })))
    .sort((a, b) => b.expira - a.expira);
}

export function acceptNotification(id, user) {
  const i = ownInvite(id, user);
  addMember(i, user.id);
  return aceito(i);
}

export function declineNotification(id, user) {
  const i = ownInvite(id, user);
  db.prepare(`DELETE FROM ${i.t.convites} WHERE id = ?`).run(i.id);
  return { ok: true };
}

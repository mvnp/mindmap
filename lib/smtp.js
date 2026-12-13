// Contas de envio de e-mail (SMTP): a do sistema, que o master edita em Funções admin, e a própria de cada usuário.
// Quem tem a própria envia por ela. Quem não tem usa a do sistema, se o master ativou isso na conta (users.smtp_sistema). As tabelas são criadas em lib/auth.js.
import dns from 'node:dns/promises';
import net from 'node:net';
import nodemailer from 'nodemailer';
import { db } from './db.js';
import { AuthError, rateLimit } from './auth.js';
import { decrypt, encrypt } from './ai.js';

const bad = msg => new AuthError(400, msg), EMAIL = /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/;
const SEGURANCA = ['auto', 'ssl', 'starttls'];   // auto: SSL na porta 465; nas outras, criptografa se o servidor oferecer

/* ---------- leitura ---------- */
const abrir = enc => { if (!enc) return ''; try { return decrypt(enc); } catch { return ''; } };   // backup de outro servidor: pede a senha de novo
const doBanco = r => ({ host: r.host, porta: r.porta, seguranca: r.seguranca, usuario: r.usuario, senha: abrir(r.senha_enc), nome: r.remetente_nome, email: r.remetente_email });
// sem nada salvo no banco, vale o .env
function doEnv() {
  const e = process.env; if (!e.SMTP_HOST) return null;
  const de = e.MAIL_FROM || 'Mindmap <no-reply@mindmap.local>', [, nome, email] = /^\s*"?(.*?)"?\s*<([^>]+)>\s*$/.exec(de) || [null, '', de.trim()];
  return { host: e.SMTP_HOST, porta: Number(e.SMTP_PORT) || 587, seguranca: 'auto', usuario: e.SMTP_USER || '', senha: e.SMTP_USER ? e.SMTP_PASS || '' : '', nome, email };
}
const linhaSistema = () => db.prepare('SELECT * FROM smtp_sistema WHERE id = 1').get();
const linhaDe = uid => db.prepare('SELECT * FROM smtp_usuarios WHERE user_id = ?').get(uid);
const sistema = () => { const r = linhaSistema(); return r?.host ? doBanco(r) : doEnv(); };
const conta = uid => db.prepare('SELECT master, smtp_sistema FROM users WHERE id = ?').get(uid);
const usaSistema = u => !!(u?.master || u?.smtp_sistema);

// por onde saem os e-mails desta pessoa. null = não envia · cfg null = o sistema ainda não tem SMTP (o e-mail vai para o log) · restrito: ver conectar()
export function envioDe(uid) {
  const u = conta(uid), r = linhaDe(uid);
  if (r) return { origem: 'proprio', cfg: doBanco(r), restrito: !u?.master };
  return usaSistema(u) ? envioDoSistema() : null;
}
export const envioDoSistema = () => ({ origem: 'sistema', cfg: sistema(), restrito: false });

// para a tela: a senha nunca sai do servidor
const semSenha = c => { const { senha, ...x } = c; return { ...x, temSenha: !!senha }; };
export function verSistema() {
  const r = linhaSistema(), c = sistema();
  return { ...(c && semSenha(c)), origem: r?.host ? 'banco' : c ? 'env' : null, novasContas: r ? !!r.novas_contas : true };
}
export function verMeu(uid) {
  const r = linhaDe(uid);
  return { ...(r && semSenha(doBanco(r))), origem: r ? 'banco' : null, sistema: usaSistema(conta(uid)) };
}

/* ---------- gravação ---------- */
// antes: a configuração atual. Senha em branco mantém a salva, mas só no mesmo servidor: senão ela poderia ser mandada para outro
function validar(b, antes) {
  const t = (k, max, nome) => { const v = String(b?.[k] ?? '').trim(); if (v.length > max || /[\x00-\x1f\x7f]/.test(v)) throw bad(`${nome}: valor inválido`); return v; };
  const c = { host: t('host', 253, 'Servidor').toLowerCase(), porta: Number(b?.porta), seguranca: b?.seguranca ?? 'auto', usuario: t('usuario', 254, 'Usuário'), senha: t('senha', 500, 'Senha'), nome: t('nome', 80, 'Nome do remetente'), email: t('email', 254, 'E-mail do remetente') };
  if (!/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(c.host)) throw bad('Informe o servidor, só o endereço. Ex.: smtp.gmail.com');
  if (!Number.isInteger(c.porta) || c.porta < 1 || c.porta > 65535) throw bad('Porta inválida. As mais comuns são 587 e 465.');
  if (!SEGURANCA.includes(c.seguranca)) throw bad('Tipo de segurança inválido');
  if (!EMAIL.test(c.email)) throw bad('Informe o e-mail do remetente');
  if (!c.usuario) c.senha = '';
  else if (!c.senha) {
    if (antes?.senha && antes.host.toLowerCase() !== c.host) throw bad('O servidor mudou: digite a senha de novo.');
    if (!antes?.senha) throw bad('Informe a senha');
    c.senha = antes.senha;
  }
  return c;
}
const COLS = ['host', 'porta', 'seguranca', 'usuario', 'senha_enc', 'remetente_nome', 'remetente_email'];
const valores = c => [c.host, c.porta, c.seguranca, c.usuario, c.senha ? encrypt(c.senha) : null, c.nome, c.email];
const gravar = (tabela, chave, id, c) => db.prepare(`INSERT INTO ${tabela} (${chave}, ${COLS.join(', ')}) VALUES (?, ${COLS.map(() => '?').join(', ')})
  ON CONFLICT (${chave}) DO UPDATE SET ${COLS.map(k => `${k} = excluded.${k}`).join(', ')}, updated_at = CURRENT_TIMESTAMP`).run(id, ...valores(c));

export function salvarSistema(b) {
  const antes = sistema(), noEnv = !linhaSistema()?.host, c = b?.host || antes ? validar(b, antes) : null;   // sem SMTP nenhum ainda dá para salvar só a opção das contas novas
  // nada mudou em relação ao .env: ele continua valendo, sem uma cópia da senha no banco
  if (c && !(noEnv && antes && Object.keys(c).every(k => c[k] === antes[k]))) gravar('smtp_sistema', 'id', 1, c);
  if (typeof b?.novasContas === 'boolean') db.prepare('INSERT INTO smtp_sistema (id, novas_contas) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET novas_contas = excluded.novas_contas').run(b.novasContas ? 1 : 0);
  return verSistema();
}
// volta ao .env (a opção das contas novas fica)
export function limparSistema() { db.prepare("UPDATE smtp_sistema SET host = '', usuario = '', senha_enc = NULL, remetente_nome = '', remetente_email = '' WHERE id = 1").run(); return verSistema(); }
export function salvarMeu(uid, b) {
  const r = linhaDe(uid), c = validar(b, r && doBanco(r));
  if (!conta(uid)?.master) conferirPorta(c.porta);
  gravar('smtp_usuarios', 'user_id', uid, c); return verMeu(uid);
}
export function limparMeu(uid) { db.prepare('DELETE FROM smtp_usuarios WHERE user_id = ?').run(uid); return verMeu(uid); }

/* ---------- envio ---------- */
// Quem não é master escolhe o servidor, mas não pode usar isto para alcançar a rede interna: só portas de e-mail e endereços públicos
const PORTAS = [25, 465, 587, 2465, 2525, 2587];
const conferirPorta = p => { if (!PORTAS.includes(p)) throw bad(`Porta não permitida. Use uma destas: ${PORTAS.join(', ')}.`); };
const interna = new net.BlockList();
for (const [ip, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]]) interna.addSubnet(ip, n, 'ipv4');
async function enderecoPublico(host) {
  const l = await dns.lookup(host, { all: true, family: 4 }).catch(() => []);
  if (!l.length) throw bad('Servidor não encontrado. Confira o endereço.');
  if (l.some(x => interna.check(x.address, 'ipv4'))) throw bad('Este servidor não é permitido: use um endereço público.');
  return l[0].address;
}

// envia por uma conta; lança o erro. Conecta no endereço já conferido, para o nome não apontar para outro lugar entre a conferência e o envio
export async function enviarPor({ cfg, restrito }, msg) {
  let host = cfg.host;
  if (restrito) { conferirPorta(cfg.porta); host = await enderecoPublico(cfg.host); }
  const t = nodemailer.createTransport({
    host, port: cfg.porta, secure: cfg.seguranca === 'ssl' || (cfg.seguranca === 'auto' && cfg.porta === 465), requireTLS: cfg.seguranca === 'starttls',
    ...(!net.isIP(cfg.host) && { tls: { servername: cfg.host } }), auth: cfg.usuario ? { user: cfg.usuario, pass: cfg.senha } : undefined, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000,
  });
  try { return await t.sendMail({ from: { name: cfg.nome, address: cfg.email }, ...msg }); } finally { t.close(); }
}

function explicar(e) {
  if (e instanceof AuthError) return e.message;
  const resposta = String(e.response || '').replace(/\s+/g, ' ').slice(0, 200), m = String(e.message);
  if (e.code === 'EAUTH') return `O servidor recusou o usuário ou a senha. Gmail e Outlook exigem uma senha de aplicativo.${resposta && ` Resposta: ${resposta}`}`;
  if (/certificate|altname/i.test(m)) return 'O certificado de segurança do servidor não é válido para este endereço.';
  if (e.code === 'ETLS' || /wrong version number|STARTTLS/i.test(m)) return 'A segurança não combina com a porta. Use SSL/TLS na 465 e STARTTLS na 587.';
  if (['EDNS', 'ENOTFOUND'].includes(e.code)) return 'Servidor não encontrado. Confira o endereço.';
  if (['ETIMEDOUT', 'ECONNECTION', 'ESOCKET', 'ECONNREFUSED'].includes(e.code)) return 'Não foi possível conectar. Confira o servidor, a porta e a segurança.';
  return resposta ? `O servidor recusou o e-mail. Resposta: ${resposta}` : 'O e-mail de teste não saiu. Confira os dados.';
}
// manda um e-mail de teste para a própria pessoa, com o que está no formulário, sem salvar
export async function testar(user, b, doSistema) {
  rateLimit(`smtp-teste:${user.id}`, 10, 600);
  const r = linhaDe(user.id), cfg = validar(b, doSistema ? sistema() : r && doBanco(r));
  try {
    await enviarPor({ cfg, restrito: !user.master }, { to: user.email, subject: 'Teste de envio do Mindmap', text: 'Se você recebeu este e-mail, a configuração de SMTP está funcionando.' });
  } catch (e) { console.error(`[mail] teste: ${e.message}`); throw bad(explicar(e)); }
  return { para: user.email };
}

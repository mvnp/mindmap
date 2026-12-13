// Contatos: o que os visitantes enviam nos formulários das landing pages. Só o dono da página lê, exporta e apaga.
import { db } from './db.js';
import { AuthError, rateLimit } from './auth.js';
import { ownPage } from './landing.js';

export const MAX_ENVIO = 32 * 1024;
const MAX_CAMPOS = 25, MAX_VALOR = 2000;
const CONHECIDOS = { nome: ['nome', 'name', 'nome_completo', 'nome-completo'], email: ['email', 'e-mail', 'mail'], telefone: ['telefone', 'whatsapp', 'celular', 'fone', 'phone', 'tel'] };

// campos: URLSearchParams do formulário. Devolve false quando foi um robô (a resposta ao visitante é a mesma)
export function receber(p, campos, ip) {
  rateLimit(`lp:contato:${p.id}:${ip}`, 8, 600); rateLimit(`lp:contato:${p.id}`, 400, 3600);
  if (campos.get('_site')) return false;
  const tudo = new Map();
  for (const [k, v] of campos) {
    const nome = k.trim().slice(0, 60), valor = v.trim().slice(0, MAX_VALOR); if (!nome || nome.startsWith('_') || !valor) continue;
    if (!tudo.has(nome) && tudo.size >= MAX_CAMPOS) break;
    tudo.set(nome, tudo.has(nome) ? `${tudo.get(nome)}, ${valor}`.slice(0, MAX_VALOR) : valor);   // caixas de seleção com o mesmo nome
  }
  if (!tudo.size) throw new AuthError(400, 'Preencha o formulário antes de enviar.');
  const pegar = nomes => { for (const k of tudo.keys()) if (nomes.includes(k.toLowerCase())) { const v = tudo.get(k); tudo.delete(k); return v.slice(0, 254); } return ''; };
  const email = pegar(CONHECIDOS.email);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AuthError(400, 'Confira o e-mail: ele parece incompleto.');
  db.prepare('INSERT INTO landing_contatos (pagina_id, nome, email, telefone, dados) VALUES (?,?,?,?,?)').run(p.id, pegar(CONHECIDOS.nome), email, pegar(CONHECIDOS.telefone), JSON.stringify(Object.fromEntries(tudo)));
  return true;
}

const ler = pid => db.prepare('SELECT id, nome, email, telefone, dados, lido, created_at FROM landing_contatos WHERE pagina_id = ? ORDER BY id DESC').all(pid).map(c => ({ ...c, dados: JSON.parse(c.dados), lido: !!c.lido }));
export const listContacts = (uid, id) => ler(ownPage(uid, id).id).slice(0, 500);
export const markRead = (uid, id) => { db.prepare('UPDATE landing_contatos SET lido = 1 WHERE pagina_id = ? AND lido = 0').run(ownPage(uid, id).id); };
export function deleteContact(uid, id, cid) { if (!db.prepare('DELETE FROM landing_contatos WHERE id = ? AND pagina_id = ?').run(Number(cid), ownPage(uid, id).id).changes) throw new AuthError(404, 'não encontrado'); }

// CSV para planilha: ponto e vírgula e BOM (Excel em português). Valor que começa como fórmula ganha um apóstrofo
const celula = v => { const t = String(v ?? ''), s = /^[=+\-@\t\r]/.test(t) ? `'${t}` : t; return `"${s.replace(/"/g, '""')}"`; };
export function exportCsv(uid, id) {
  const p = ownPage(uid, id), l = ler(p.id), extras = [...new Set(l.flatMap(c => Object.keys(c.dados)))];
  const linhas = [['Data (UTC)', 'Nome', 'E-mail', 'Telefone', ...extras], ...l.map(c => [c.created_at, c.nome, c.email, c.telefone, ...extras.map(k => (Object.hasOwn(c.dados, k) ? c.dados[k] : ''))])];
  return { nome: `contatos-${p.slug}.csv`, csv: `﻿${linhas.map(x => x.map(celula).join(';')).join('\r\n')}` };
}

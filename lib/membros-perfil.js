// Meu perfil, na Academy: os dados cadastrais da própria pessoa.
import { db } from './db.js';
import { validateProfile } from './auth.js';

export function lerPerfil(uid) { const u = db.prepare('SELECT nome, sobrenome, email, telefone, whatsapp, aniversario FROM users WHERE id = ?').get(uid); return Object.fromEntries(Object.entries(u).map(([k, v]) => [k, v || ''])); }
export function salvarPerfil(uid, b) {
  const era = lerPerfil(uid), { email, ...c } = validateProfile({ ...era, ...b, email: era.email }, { telefoneOpcional: true }), k = Object.keys(c);
  db.prepare(`UPDATE users SET ${k.map(x => `${x} = ?`).join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(...k.map(x => c[x]), uid);
  return lerPerfil(uid);
}

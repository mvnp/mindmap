// Comentários das aulas: comentário e resposta (dois níveis), com anexos, e os avisos do sino.
import { db, tx } from './db.js';
import { AuthError } from './auth.js';
import { LIMITS } from './conteudo.js';
import { acessoAula, anexosDe, comArquivos, conferir, missing, soltarArquivos } from './membros.js';
import { gere, vinculado } from './membros-areas.js';
import { MAX } from './membros-core.js';

const bad = msg => new AuthError(400, msg);
const nomeDe = c => (c.nome ? `${c.nome} ${c.sobrenome}`.trim() : 'Conta excluída');
const SELECT = 'SELECT c.*, u.nome, u.sobrenome, u.master FROM membros_comentarios c LEFT JOIN users u ON u.id = c.user_id';

// equipe: quem administra a Academy da aula ou um master
const ver = (user, c, area) => (c.removido
  ? { id: c.id, pai_id: c.pai_id, removido: true, created_at: c.created_at, arquivos: [] }
  : { id: c.id, pai_id: c.pai_id, texto: c.texto, nome: nomeDe(c), equipe: !!c.master || (!!c.user_id && vinculado(c.user_id, area)), meu: c.user_id === user.id, created_at: c.created_at, arquivos: anexosDe('comentario', c.id) });
// do mais novo ao mais antigo; as respostas, na ordem da conversa
export function listar(user, aulaId) {
  const a = acessoAula(user, aulaId), todos = db.prepare(`${SELECT} WHERE c.aula_id = ? ORDER BY c.id`).all(a.id).map(c => ver(user, c, a.area));
  return todos.filter(c => !c.pai_id).reverse().map(c => ({ ...c, respostas: todos.filter(r => r.pai_id === c.id) }));
}
export function comentar(user, aulaId, b, files = []) {
  const a = acessoAula(user, aulaId), texto = String(b.texto ?? '').trim(), pai = b.pai ? db.prepare('SELECT * FROM membros_comentarios WHERE id = ? AND aula_id = ?').get(Number(b.pai), a.id) : null;
  if (b.pai && (!pai || pai.removido)) throw missing();
  if (pai?.pai_id) throw bad('Responda ao comentário principal: a conversa tem só dois níveis');
  if (!texto && !files.length) throw bad('Escreva um comentário ou anexe um arquivo');
  if (texto.length > MAX.comentario) throw bad(`O comentário passa de ${MAX.comentario} caracteres`);
  if (files.length > LIMITS.arquivosPorBloco) throw bad(`No máximo ${LIMITS.arquivosPorBloco} arquivos por comentário`);
  const prontos = conferir(files, 'comentario');
  comArquivos(gravar => {
    const id = Number(db.prepare('INSERT INTO membros_comentarios (aula_id, pai_id, user_id, texto) VALUES (?,?,?,?)').run(a.id, pai?.id ?? null, user.id, texto).lastInsertRowid);
    gravar('comentario', id, 'anexo', prontos);
  });
  return listar(user, a.id);
}
// dentro de uma transação. Com respostas de outras pessoas, o comentário some e o lugar dele fica. Devolve o que falta apagar do disco
function apagar(c) {
  const respostas = db.prepare('SELECT id, user_id FROM membros_comentarios WHERE pai_id = ?').all(c.id), dele = respostas.filter(r => r.user_id === c.user_id).map(r => r.id);
  if (dele.length < respostas.length) {
    const limpar = soltarArquivos('comentario', [c.id]);
    db.prepare("UPDATE membros_comentarios SET removido = 1, texto = '', user_id = NULL WHERE id = ?").run(c.id);
    return limpar;
  }
  const limpar = soltarArquivos('comentario', [c.id, ...dele]);
  db.prepare('DELETE FROM membros_comentarios WHERE id = ?').run(c.id);
  // a última resposta de um comentário já removido leva o lugar dele junto
  if (c.pai_id) db.prepare('DELETE FROM membros_comentarios WHERE id = ? AND removido = 1 AND NOT EXISTS (SELECT 1 FROM membros_comentarios r WHERE r.pai_id = ?)').run(c.pai_id, c.pai_id);
  return limpar;
}
export function excluir(user, id) {
  const c = db.prepare('SELECT * FROM membros_comentarios WHERE id = ? AND removido = 0').get(Number(id)); if (!c) throw missing();
  const a = acessoAula(user, c.aula_id);
  if (!gere(user, a.area) && c.user_id !== user.id) throw new AuthError(403, 'Você só pode excluir os seus comentários');
  tx(() => apagar(c))();
  return listar(user, c.aula_id);
}
// conta excluída: tudo o que a pessoa escreveu sai. Dentro da transação; a função devolvida apaga os arquivos
export function apagarDe(uid) {
  const fim = [];
  for (const { id } of db.prepare('SELECT id FROM membros_comentarios WHERE user_id = ? ORDER BY id DESC').all(uid)) {
    const c = db.prepare('SELECT * FROM membros_comentarios WHERE id = ?').get(id); if (c) fim.push(apagar(c));
  }
  return () => fim.forEach(f => f());
}

/* ---------- sino: respostas aos meus comentários e, para quem ensina, todo comentário nas aulas das próprias Academies ---------- */
const DAS_MINHAS_AREAS = 'SELECT a.id FROM membros_aulas a JOIN membros_modulos m ON m.id = a.pai_id JOIN membros_categorias g ON g.id = m.pai_id JOIN membros_cursos k ON k.id = g.pai_id JOIN membros_projetos p ON p.id = k.pai_id JOIN membros_area_usuarios v ON v.area_id = p.area_id WHERE v.user_id = ?';
export function avisos(user) {
  const visto = db.prepare('SELECT visto FROM membros_avisos WHERE user_id = ?').get(user.id)?.visto ?? 0;
  return db.prepare(`${SELECT} WHERE c.removido = 0 AND c.user_id IS NOT NULL AND c.user_id != ? AND (c.pai_id IN (SELECT id FROM membros_comentarios WHERE user_id = ?) OR c.aula_id IN (${DAS_MINHAS_AREAS})) ORDER BY c.id DESC LIMIT 30`).all(user.id, user.id, user.id).flatMap(c => {
    try { const a = acessoAula(user, c.aula_id); return [{ id: c.id, nome: nomeDe(c), texto: c.texto.slice(0, 160), resposta: !!c.pai_id, aula: a.titulo, url: `/membros/${a.caminho}#comentarios`, created_at: c.created_at, novo: c.id > visto }]; }
    catch { return []; }   // aula que deixou de estar liberada
  });
}
export const marcarVistos = (user, id) => { db.prepare('INSERT INTO membros_avisos (user_id, visto) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET visto = MAX(visto, excluded.visto)').run(user.id, Number(id) || 0); };

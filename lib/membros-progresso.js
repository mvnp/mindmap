// Quanto de cada vídeo o aluno assistiu, aulas concluídas e o relatório do professor.
import { db, tx } from './db.js';
import { AuthError } from './auth.js';
import { acessoAula, areaDoItem, missing } from './membros.js';
import { gere } from './membros-areas.js';
import { MINIMO, somar, unir } from './membros-core.js';

const bad = msg => new AuthError(400, msg);
const ler = (uid, aula) => db.prepare('SELECT * FROM membros_progresso WHERE user_id = ? AND aula_id = ?').get(uid, aula);
const abrir = (uid, aula) => { db.prepare('INSERT OR IGNORE INTO membros_progresso (user_id, aula_id) VALUES (?,?)').run(uid, aula); return ler(uid, aula); };
const publico = (a, p) => ({ assistido: p.assistido, posicao: p.posicao, concluida: !!p.concluida_em, parte: a.duracao ? Math.min(1, p.assistido / a.duracao) : 0 });

// O player manda o trecho que acabou de tocar: { de, ate, posicao } em segundos do vídeo. Pular ou rever não soma (os trechos são unidos),
// e o trecho não pode ser maior do que cabe no tempo real desde o último envio, com o vídeo a até 2x. O último envio vale para a pessoa, não para a aula:
// abrir várias aulas ao mesmo tempo não rende mais
const VELOCIDADE = 2, FOLGA = 3, TETO = 45;
export function registrar(user, id, b, agora = Date.now()) {
  const a = acessoAula(user, id); if (!a.video_id) throw bad('Esta aula não tem vídeo');
  const num = v => (Number.isFinite(Number(v)) ? Math.min(Math.max(Number(v), 0), a.duracao) : 0);
  const de = num(b.de), posicao = num(b.posicao);
  return tx(() => {
    const antes = abrir(user.id, a.id), ultima = db.prepare('SELECT MAX(batida) AS t FROM membros_progresso WHERE user_id = ?').get(user.id).t;
    const cabe = Math.min(TETO, ultima ? Math.max(0, agora - ultima) / 1000 * VELOCIDADE + FOLGA : TETO / 2), ate = Math.min(num(b.ate), de + cabe);
    const trechos = unir(JSON.parse(antes.trechos), [de, ate]), assistido = somar(trechos), meta = a.duracao * MINIMO;
    const conclui = antes.assistido < meta && assistido >= meta;   // só ao cruzar os 80%: quem desmarcar depois continua desmarcado
    db.prepare(`UPDATE membros_progresso SET trechos = ?, assistido = ?, posicao = ?, batida = ?, visto_em = CURRENT_TIMESTAMP${conclui ? ', concluida_em = COALESCE(concluida_em, CURRENT_TIMESTAMP)' : ''} WHERE user_id = ? AND aula_id = ?`)
      .run(JSON.stringify(trechos.map(t => t.map(x => Math.round(x * 100) / 100))), assistido, posicao, agora, user.id, a.id);
    return publico(a, ler(user.id, a.id));
  });
}
// marcar à mão: com vídeo, só depois dos 80%
export function concluir(user, id, sim) {
  const a = acessoAula(user, id), p = abrir(user.id, a.id);
  if (sim && a.video_id && p.assistido < a.duracao * MINIMO) throw new AuthError(409, `Assista pelo menos ${MINIMO * 100}% do vídeo para concluir esta aula`);
  db.prepare(`UPDATE membros_progresso SET concluida_em = ${sim ? 'COALESCE(concluida_em, CURRENT_TIMESTAMP)' : 'NULL'}, visto_em = CURRENT_TIMESTAMP WHERE user_id = ? AND aula_id = ?`).run(user.id, a.id);
  return publico(a, ler(user.id, a.id));
}

// por curso: cada matriculado com a parte assistida de cada aula
export function relatorio(cursoId, user) {
  const curso = db.prepare('SELECT id, titulo FROM membros_cursos WHERE id = ?').get(Number(cursoId)); if (!curso || (user && !gere(user, areaDoItem('curso', curso.id)))) throw missing();
  const aulas = db.prepare(`SELECT a.id, a.titulo, a.duracao, a.video_id IS NOT NULL AS video, m.titulo AS modulo, c.titulo AS categoria FROM membros_aulas a JOIN membros_modulos m ON m.id = a.pai_id JOIN membros_categorias c ON c.id = m.pai_id
    WHERE c.pai_id = ? ORDER BY c.ordem, c.id, m.ordem, m.id, a.ordem, a.id`).all(curso.id).map(a => ({ ...a, video: !!a.video }));
  const prog = Map.groupBy(db.prepare(`SELECT p.user_id, p.aula_id, p.assistido, p.concluida_em, p.visto_em FROM membros_progresso p JOIN membros_aulas a ON a.id = p.aula_id JOIN membros_modulos m ON m.id = a.pai_id JOIN membros_categorias c ON c.id = m.pai_id WHERE c.pai_id = ?`).all(curso.id), p => p.user_id);
  const alunos = db.prepare('SELECT u.id, u.nome, u.sobrenome, u.email, t.expira_em FROM membros_matriculas t JOIN users u ON u.id = t.user_id WHERE t.curso_id = ? ORDER BY u.nome COLLATE NOCASE, u.sobrenome COLLATE NOCASE').all(curso.id).map(u => {
    const meu = new Map((prog.get(u.id) || []).map(p => [p.aula_id, p]));
    return {
      id: u.id, nome: `${u.nome} ${u.sobrenome}`.trim(), email: u.email, ate: u.expira_em, visto: [...meu.values()].map(p => p.visto_em).sort().at(-1) ?? null,
      aulas: aulas.map(a => { const p = meu.get(a.id), parte = p && a.duracao ? Math.min(1, p.assistido / a.duracao) : 0; return { parte, ok: a.video ? parte >= MINIMO - 1e-9 : !!p?.concluida_em, concluida: !!p?.concluida_em }; }),
    };
  });
  return { curso, aulas, alunos };
}

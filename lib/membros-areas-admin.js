// Funções admin › Academy (somente master): cria, edita, desativa e exclui Academies e vincula usuários a elas.
import { db } from './db.js';
import { AuthError } from './auth.js';
import { arrumar, ferramentasDe } from './ferramentas.js';
import { areaDe, nomeDaArea, responsaveis, slugLivre, vincular } from './membros-areas.js';
import { gravarArea } from './membros-areas-editar.js';
import { adotar, deleteItem, desligar, missing, soltarArquivos } from './membros.js';
import { regras } from './membros-produtos.js';
import { aposentar } from './membros-videos.js';

const alunosDe = id => db.prepare('SELECT a.aluno_id AS id, u.master, u.ferramentas, (SELECT COUNT(*) FROM membros_matriculas t JOIN membros_cursos c ON c.id = t.curso_id JOIN membros_projetos p ON p.id = c.pai_id WHERE t.user_id = a.aluno_id AND p.area_id = a.area_id) AS cursos FROM membros_alunos a JOIN users u ON u.id = a.aluno_id WHERE a.area_id = ?').all(id).map(u => ({ id: u.id, cursos: u.cursos, professor: ferramentasDe(u).includes('professor') }));
const conta = (sql, id) => db.prepare(`SELECT COUNT(*) AS n FROM ${sql}`).get(id).n;
const ver = id => ({
  ...areaDe(id), usuarios: responsaveis(id),
  projetos: conta('membros_projetos WHERE area_id = ?', id), cursos: conta('membros_cursos c JOIN membros_projetos p ON p.id = c.pai_id WHERE p.area_id = ?', id),
  produtos: conta('membros_produtos WHERE area_id = ?', id), alunos: alunosDe(id),
});
const existe = id => { const a = areaDe(id); if (!a) throw missing(); return a.id; };
export const listAreas = () => { adotar(); return db.prepare('SELECT id FROM membros_areas ORDER BY nome COLLATE NOCASE, id').all().map(a => ver(a.id)); };

// O perfil da pessoa decide o papel: professor ou master administra; qualquer outro entra como aluno, com a Academy liberada, e os cursos saem em Alunos.
// Só recebe quem entra e quem sai, para não desfazer um aluno cadastrado enquanto o formulário estava aberto
function setVinculos(area, { vincular: entram = [], desvincular: saem = [] }) {
  const pessoa = id => { const u = db.prepare('SELECT id, master, ferramentas FROM users WHERE id = ?').get(Number(id)); if (!u) throw new AuthError(400, 'Usuário não encontrado'); return { id: u.id, lista: ferramentasDe(u) }; };
  if (!Array.isArray(entram) || !Array.isArray(saem)) throw new AuthError(400, 'Lista de usuários inválida');
  for (const u of saem.map(pessoa)) {
    db.prepare('DELETE FROM membros_area_usuarios WHERE area_id = ? AND user_id = ?').run(area, u.id);
    if (!u.lista.includes('professor')) desligar(area, u.id);
  }
  for (const u of entram.map(pessoa)) {
    if (u.lista.includes('professor')) {
      db.prepare('INSERT OR IGNORE INTO membros_area_usuarios (area_id, user_id) VALUES (?,?)').run(area, u.id);
      db.prepare('DELETE FROM membros_alunos WHERE area_id = ? AND aluno_id = ?').run(area, u.id);   // quem administra não é aluno dela
    } else {
      vincular(area, u.id); if (!u.lista.includes('membros')) db.prepare('UPDATE users SET ferramentas = ? WHERE id = ?').run(arrumar([...u.lista, 'membros']).join(','), u.id);
    }
  }
  if (!db.prepare('SELECT 1 FROM membros_area_usuarios WHERE area_id = ? UNION SELECT 1 FROM membros_alunos WHERE area_id = ?').get(area, area)) throw new AuthError(400, 'Vincule ao menos um usuário');
}
// b: { nome, slug?, ativo?, vincular: [ids] } e a headline (lib/membros-areas-editar.js). files: a capa dela
export function addArea(b, files) {
  const nome = nomeDaArea(b.nome), criar = () => Number(db.prepare('INSERT INTO membros_areas (nome, slug, ativo) VALUES (?,?,?)').run(nome, slugLivre(b.slug || nome), b.ativo === false ? 0 : 1).lastInsertRowid);
  return ver(gravarArea(criar, b, files, id => setVinculos(id, b)));
}
// só muda o que foi enviado: { ativo } sozinho ativa ou desativa. b: { nome?, slug?, ativo?, vincular?: [ids], desvincular?: [ids] } e a headline
export function editArea(pedida, b, files) {
  return ver(gravarArea(existe(pedida), b, files, id => {
    if (b.ativo !== undefined) db.prepare('UPDATE membros_areas SET ativo = ? WHERE id = ?').run(b.ativo ? 1 : 0, id);
    if (b.vincular || b.desvincular) setVinculos(id, b);
  }));
}
// apaga tudo o que é dela, com os arquivos e os vídeos da biblioteca. As contas dos alunos e dos professores continuam
export function removeArea(pedida) {
  const id = existe(pedida), de = t => db.prepare(`SELECT id FROM ${t} WHERE area_id = ?`).all(id).map(r => r.id);
  de('membros_produtos').forEach(i => regras('produto').excluir(i)); de('membros_projetos').forEach(i => deleteItem('projeto', i));
  const limpar = [soltarArquivos('area', [id]), aposentar(id)]; db.prepare('DELETE FROM membros_areas WHERE id = ?').run(id); limpar.forEach(f => f());
}

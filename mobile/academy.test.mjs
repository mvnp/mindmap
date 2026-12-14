// Execute na raiz com node --test mobile/academy.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { ehApp } from '../lib/app.js';

process.env.MINDMAP_DB = ':memory:';
const { db } = await import('../lib/db.js');
const { createUser, userDe } = await import('../lib/auth.js');
const { arvore, getAula, getArquivo } = await import('../lib/membros.js');
const { formatoVideo } = await import('../lib/membros-videos.js');
const { registrar } = await import('../lib/membros-progresso.js');

test('o marcador distingue a versão inteira do app', () => {
  const app = valor => ehApp(new Headers({ 'user-agent': valor }));
  assert.ok(app('Android AcademyApp/1'));
  assert.ok(!app('AcademyApp/10'));
  assert.ok(!app('Navegador'));
});

test('proporção da Bunny e rotação em graus', () => {
  assert.equal(formatoVideo({ width: 1920, height: 1080 }), '16:9');
  assert.equal(formatoVideo({ width: 1080, height: 1920 }), '9:16');
  assert.equal(formatoVideo({ width: 1920, height: 1080, rotation: 90 }), '9:16');
  assert.equal(formatoVideo({ width: 1080, height: 1920, rotation: -90 }), '16:9');
  assert.equal(formatoVideo(null), '');
});

test('master sem matrícula abre todas as Academies e aluno só abre o conteúdo liberado', () => {
  const pessoa = nome => userDe(createUser({ nome, sobrenome: 'Teste', email: nome + '@example.invalid', senha: crypto.randomUUID(), master: nome === 'master', ferramentas: 'membros' }));
  const master = pessoa('master'), aluno = pessoa('aluno');
  for (const id of [101, 102]) {
    db.exec(`
      INSERT INTO membros_areas(id,nome,slug) VALUES(${id},'Academy','a${id}');
      INSERT INTO membros_projetos(id,area_id,titulo,slug) VALUES(${id},${id},'Projeto','p${id}');
      INSERT INTO membros_cursos(id,pai_id,titulo,slug,link_compra) VALUES(${id},${id},'Curso','curso','https://exemplo.invalid');
      INSERT INTO membros_categorias(id,pai_id,titulo,slug,ativo) VALUES(${id},${id},'Categoria','categoria',1);
      INSERT INTO membros_modulos(id,pai_id,titulo,slug,ativo) VALUES(${id},${id},'Módulo','modulo',1);
      INSERT INTO membros_aulas(id,pai_id,titulo,slug,provedor,video_id,duracao) VALUES(${id},${id},'Aula','aula','bunny','1/v${id}',100);
      INSERT INTO membros_arquivos(id,alvo,alvo_id,papel,nome,caminho,mime,tipo,tamanho) VALUES(${id},'aula',${id},'anexo','a.pdf','a.pdf','application/pdf','pdf',100);
    `);
  }
  db.prepare('INSERT INTO membros_alunos(area_id,aluno_id,ativo) VALUES(101,?,1)').run(aluno.id);
  const cursos = (user, app) => arvore(user, undefined, app).flatMap(p => p.cursos);
  assert.deepEqual(cursos(master, true).map(c => c.liberado), [true, true]);
  assert.deepEqual(cursos(aluno, true).map(c => c.liberado), [false]);
  assert.equal(cursos(aluno, true)[0].link_compra, '');
  assert.ok(cursos(aluno, false)[0].link_compra);
  assert.equal(getAula(master, 102).id, 102);
  assert.throws(() => getAula(aluno, 102));
  assert.throws(() => getArquivo(aluno, 102));
  db.prepare('INSERT INTO membros_matriculas(user_id,curso_id) VALUES(?,101)').run(aluno.id);
  assert.equal(getArquivo(aluno, 101).id, 101);
  assert.equal(registrar(aluno, 101, { de: 99, ate: 100, posicao: 100 }).concluida, false);
  db.exec("UPDATE membros_matriculas SET expira_em = '2000-01-01' WHERE curso_id = 101");
  assert.throws(() => getAula(aluno, 101));
  assert.throws(() => getArquivo(aluno, 101));
});

// Exportar e importar o banco inteiro (somente master). Os arquivos anexados aos blocos (pasta uploads) NÃO fazem parte do banco.
//  - exportar: cópia consistente (VACUUM INTO) sem sessões nem tokens de uso único
//  - importar: valida o arquivo, salva uma cópia do banco atual e SUBSTITUI os dados numa única transação.
//    O esquema em uso é mantido (só os dados são copiados, pelas colunas em comum), então um backup mais antigo também serve.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { db, DB_PATH, tx, seedFeatures } from './db.js';
import './conteudo.js';   // garante que as tabelas de conteúdo existam
import './roadmap.js';    // … as do Roadmap
import './kanban.js';     // … as do Kanban
import './funcionalidades.js'; // … a das funcionalidades
import './saldo.js';      // … a do saldo de IA
import './usuarios.js';   // … e as da Academy e das landing pages: sem elas, um backup importado logo depois de reiniciar as perderia sem avisar
import { AuthError } from './auth.js';
const { DatabaseSync } = process.getBuiltinModule('node:sqlite');

export const MAX_IMPORT = 100 * 1024 * 1024;   // abaixo do proxyClientMaxBodySize (next.config.mjs)
const EPHEMERAL = ['sessions', 'auth_tokens'];  // nunca saem nem entram: um backup não pode reviver um login ou link antigo
const REQUIRED = ['users', 'projects', 'nodes'];

const q = n => `"${String(n).replaceAll('"', '""')}"`;
const tablesOf = (conn, schema = 'main') => conn.prepare(`SELECT name FROM ${schema}.sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`).all().map(r => r.name);
const colsOf = (conn, table, schema = 'main') => conn.prepare(`PRAGMA ${schema}.table_info(${q(table)})`).all().map(c => c.name);
const tmpFile = () => path.join(os.tmpdir(), `mindmap-${crypto.randomUUID()}.db`);
const remove = f => { for (const s of ['', '-wal', '-shm', '-journal']) fs.rmSync(f + s, { force: true }); };
export const stamp = (d = new Date()) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19).replace('T', '-').replaceAll(':', '');

export function exportDatabase() {
  const tmp = tmpFile();
  try {
    db.prepare('VACUUM INTO ?').run(tmp);
    const copy = new DatabaseSync(tmp);
    try {
      copy.exec('PRAGMA journal_mode = DELETE; PRAGMA secure_delete = ON;');
      for (const t of EPHEMERAL) copy.exec(`DELETE FROM ${q(t)}`);
      copy.exec('VACUUM');
    } finally { copy.close(); }
    return fs.readFileSync(tmp);
  } finally { remove(tmp); }
}

// confere o arquivo antes de qualquer alteração; devolve os e-mails dos usuários master que ele contém
function inspect(file) {
  let src;
  try {
    src = new DatabaseSync(file);
    src.exec('PRAGMA journal_mode = DELETE');
    if (src.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') throw new AuthError(400, 'O arquivo está corrompido (falhou na verificação de integridade).');
    const tables = tablesOf(src);
    const missing = REQUIRED.filter(t => !tables.includes(t));
    if (missing.length) throw new AuthError(400, `Este não é um banco do mindmap (faltam as tabelas: ${missing.join(', ')}). Use um arquivo gerado pelo botão Exportar.`);
    const cols = colsOf(src, 'users');
    const masters = cols.includes('master') && cols.includes('senha_hash')
      ? src.prepare(`SELECT email FROM users WHERE master = 1 AND senha_hash LIKE 'scrypt$%'${cols.includes('verificado') ? ' AND verificado = 1' : ''}${cols.includes('bloqueado') ? ' AND bloqueado = 0' : ''}`).all().map(r => r.email)
      : [];
    if (!masters.length) throw new AuthError(400, 'O arquivo não tem nenhum usuário master verificado e sem bloqueio: depois de importar, ninguém conseguiria administrar o sistema.');
    return masters;
  } catch (e) {
    if (e instanceof AuthError) throw e;
    throw new AuthError(400, 'Não foi possível ler o arquivo como um banco SQLite.');
  } finally { try { src?.close(); } catch {} }
}

export function importDatabase(bytes) {
  if (bytes.length > MAX_IMPORT) throw new AuthError(413, 'Arquivo grande demais (máx. 100 MB).');
  if (bytes.subarray(0, 16).toString('latin1') !== 'SQLite format 3\0') throw new AuthError(400, 'O arquivo não é um banco SQLite.');
  const tmp = tmpFile();
  try {
    fs.writeFileSync(tmp, bytes);
    const masters = inspect(tmp);

    // começa com o nome do banco: já fica fora do git, da imagem Docker e do deploy. Sufixo -2, -3… se já houver uma do mesmo segundo
    const base = `${DB_PATH}.backup-${stamp()}`;
    let backup = `${base}.db`;
    for (let i = 2; fs.existsSync(backup); i++) backup = `${base}-${i}.db`;
    db.prepare('VACUUM INTO ?').run(backup);

    db.exec('PRAGMA foreign_keys = OFF');   // a ordem das tabelas não importa; as chaves são conferidas antes do COMMIT
    try {
      db.prepare('ATTACH DATABASE ? AS imp').run(tmp);
      try { copyAll(); } finally { db.exec('DETACH DATABASE imp'); }
    } catch (e) {
      if (e instanceof AuthError) throw e;
      console.error(e);
      throw new AuthError(400, `Importação cancelada, nada foi alterado: ${e.message}`);
    } finally { db.exec('PRAGMA foreign_keys = ON'); }

    seedFeatures();                    // completa funcionalidades que um backup antigo não tinha
    globalThis.__mmDbJournal?.clear(); // o "desfazer" do assistente do banco se referia aos dados antigos
    return { backup: path.basename(backup), masters };
  } finally { remove(tmp); }
}

function copyAll() {
  tx(() => {
    const mine = tablesOf(db), theirs = new Set(tablesOf(db, 'imp'));
    for (const t of mine) db.exec(`DELETE FROM main.${q(t)}`);
    for (const t of mine) {
      if (!theirs.has(t) || EPHEMERAL.includes(t)) continue;
      const src = new Set(colsOf(db, t, 'imp'));
      const cols = colsOf(db, t).filter(c => src.has(c)).map(q).join(', ');
      if (cols) db.exec(`INSERT INTO main.${q(t)} (${cols}) SELECT ${cols} FROM imp.${q(t)}`);
    }
    // contadores AUTOINCREMENT do arquivo (ids já usados e apagados não voltam)
    if (db.prepare("SELECT 1 FROM imp.sqlite_master WHERE name = 'sqlite_sequence'").get()) {
      for (const r of db.prepare('SELECT name, seq FROM imp.sqlite_sequence').all()) {
        if (!mine.includes(r.name)) continue;
        db.prepare('DELETE FROM main.sqlite_sequence WHERE name = ?').run(r.name);
        db.prepare('INSERT INTO main.sqlite_sequence (name, seq) VALUES (?, ?)').run(r.name, r.seq);
      }
    }
    for (const r of db.prepare('SELECT id FROM projects WHERE uuid IS NULL').all()) db.prepare('UPDATE projects SET uuid = ? WHERE id = ?').run(crypto.randomUUID(), r.id);
    // backup de antes de o aluno ter situação: quem já era aluno continua entrando
    if (theirs.has('membros_alunos') && !colsOf(db, 'membros_alunos', 'imp').includes('ativo')) db.exec('UPDATE main.membros_alunos SET ativo = 1');
    const broken = db.prepare('PRAGMA main.foreign_key_check').all();
    if (broken.length) throw new AuthError(400, `Importação cancelada, nada foi alterado: o arquivo tem referências quebradas (tabela ${broken[0].table}).`);
  });
}

// Funcionalidades futuras de cada ferramenta: o painel da direita e o importador das Funções admin. (As do Mindmap ficam na tabela features, em lib/db.js.)
// O conteúdo não vem no código: entra pelo arquivo exportacoes/funcionalidades.json, em Funções admin › Funcionalidades.
// A lista 'seguranca' é do sistema inteiro e só do master. O arquivo dela não vai para o git: diz o que ainda falta proteger.
import { db, tx } from './db.js';
import { AuthError } from './auth.js';
import { FERRAMENTAS } from './ferramentas.js';
import './roadmap.js';

db.exec(`CREATE TABLE IF NOT EXISTS funcionalidades (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ferramenta TEXT NOT NULL,                     -- roadmap | kanban | membros | landing | seguranca
  titulo TEXT NOT NULL,
  descricao TEXT NOT NULL,
  importancia INTEGER NOT NULL CHECK (importancia BETWEEN 1 AND 10),
  urgencia INTEGER CHECK (urgencia BETWEEN 1 AND 10),          -- nula nas que já nasceram feitas
  complexidade TEXT CHECK (complexidade IN ('B', 'M', 'A')),   -- baixa, média ou alta
  ajuda TEXT NOT NULL DEFAULT '',               -- como ajuda o usuário (opcional)
  feita INTEGER NOT NULL DEFAULT 0,
  UNIQUE (ferramenta, titulo)
);`);
// departamento: agrupa a lista de segurança (as das ferramentas não usam)
try { db.exec("ALTER TABLE funcionalidades ADD COLUMN departamento TEXT NOT NULL DEFAULT ''"); } catch {}

export const SEGURANCA = 'seguranca', COM_PAINEL = ['roadmap', 'kanban', 'membros', 'landing', SEGURANCA];
export const MAX_ARQUIVO = 5 * 1024 * 1024;
const FORMATO = 'mindmap-funcionalidades', MAX_ITENS = 10000, COMPLEXIDADE = { B: 'Baixa', M: 'Média', A: 'Alta' };
const nomeDe = id => (id === SEGURANCA ? 'Segurança' : FERRAMENTAS.find(f => f.id === id).nome); export const ONDE = { roadmap: 'Roadmap (gerador de roteiros)', kanban: 'Kanban (quadros de demandas)', membros: 'Academy (cursos e mentorias)', landing: 'Landing Pages (gerador de páginas com IA)',
  seguranca: 'Segurança do sistema inteiro (Mindmap, Roadmap, Kanban, Academy e Landing Pages)' };

// As do Roadmap tinham tabela própria. Ela continua existindo, vazia, para receber um backup antigo; o que houver nela passa para cá
function trazerAntigas() {
  if (!db.prepare('SELECT 1 FROM roadmap_funcionalidades LIMIT 1').get()) return;
  tx(() => {
    const ins = db.prepare(`INSERT INTO funcionalidades (ferramenta, titulo, descricao, importancia, complexidade, ajuda, feita) VALUES ('roadmap', ?, ?, ?, ?, ?, ?)
      ON CONFLICT (ferramenta, titulo) DO UPDATE SET feita = MAX(feita, excluded.feita)`);
    for (const f of db.prepare('SELECT * FROM roadmap_funcionalidades ORDER BY id').all()) {
      const t = f.explicacao_ia || '', c = /^Nível de complexidade: ([BMA])/m.exec(t)?.[1] ?? null;
      ins.run(f.titulo, f.descricao, f.importancia, c, /^Como ajuda: (.+)$/m.exec(t)?.[1] ?? '', f.checked);
    }
    db.exec('DELETE FROM roadmap_funcionalidades');
  });
}

// texto do botão de copiar: pronto para colar numa IA
const explicacao = f => [`Funcionalidade: ${f.titulo}`, `Onde: ${ONDE[f.ferramenta]}`, f.departamento && `Departamento: ${f.departamento}`, `O que é: ${f.descricao}`, f.ajuda && `Como ajuda: ${f.ajuda}`, f.complexidade && `Nível de complexidade: ${COMPLEXIDADE[f.complexidade]}`,
  `Grau de importância: ${f.importancia} de 10`, f.urgencia && `Grau de urgência: ${f.urgencia} de 10`].filter(Boolean).join('\n');

const tela = f => ({ id: f.id, titulo: f.titulo, descricao: f.descricao, importancia: f.importancia, urgencia: f.urgencia, complexidade: f.complexidade, ajuda: f.ajuda, departamento: f.departamento, checked: !!f.feita, explicacao_ia: explicacao(f) });

export function listar(ferramenta) {
  trazerAntigas();
  return db.prepare('SELECT * FROM funcionalidades WHERE ferramenta = ? ORDER BY importancia DESC, urgencia DESC, id').all(ferramenta)
    .map(tela);
}
export function marcar(ferramenta, id, feita) {
  if (!db.prepare('UPDATE funcionalidades SET feita = ? WHERE id = ? AND ferramenta = ?').run(feita ? 1 : 0, Number(id), ferramenta).changes) throw new AuthError(404, 'Funcionalidade não encontrada.');
}
// Edição pelo modal do painel. Vale a mesma regra do importador: título ou descrição igual à de outra da ferramenta é repetição
export function editar(ferramenta, id, b) {
  return tx(() => {
    const a = db.prepare('SELECT * FROM funcionalidades WHERE id = ? AND ferramenta = ?').get(Number(id), ferramenta); if (!a) throw new AuthError(404, 'Funcionalidade não encontrada.');
    const f = validar({ ...a, ...b }, m => new AuthError(400, `Não foi possível salvar: ${m}.`)), t = chave(f.titulo), d = chave(f.descricao);
    for (const o of db.prepare('SELECT titulo, descricao FROM funcionalidades WHERE ferramenta = ? AND id <> ?').all(ferramenta, a.id)) {
      const igual = chave(o.titulo) === t ? 'este título' : chave(o.descricao) === d ? 'esta descrição' : null;
      if (igual) throw new AuthError(409, `Já existe uma funcionalidade com ${igual}: “${o.titulo}”.`);
    }
    db.prepare(`UPDATE funcionalidades SET ${COLUNAS.map(c => `${c} = ?`).join(', ')} WHERE id = ?`).run(...COLUNAS.map(c => f[c]), a.id);
    return tela({ ...a, ...f });
  });
}
export function resumo() {
  trazerAntigas();
  const n = new Map(db.prepare('SELECT ferramenta, COUNT(*) total, SUM(feita) feitas FROM funcionalidades GROUP BY ferramenta').all().map(r => [r.ferramenta, r]));
  return COM_PAINEL.map(id => ({ id, nome: nomeDe(id), total: n.get(id)?.total ?? 0, feitas: n.get(id)?.feitas ?? 0 }));
}

/* ---------- arquivo ---------- */
const COLUNAS = ['titulo', 'descricao', 'importancia', 'urgencia', 'complexidade', 'ajuda', 'departamento'];
// seguranca: só a lista de segurança. Ela nunca sai junto com as outras, para não ir parar num arquivo que pode ser publicado
export function exportar(seguranca = false) {
  trazerAntigas();
  const itens = db.prepare(`SELECT * FROM funcionalidades WHERE ferramenta ${seguranca ? '=' : '<>'} ? ORDER BY ferramenta, id`).all(SEGURANCA)
    .map(f => ({ ferramenta: f.ferramenta, ...Object.fromEntries(COLUNAS.filter(c => c !== 'departamento' || f[c]).map(c => [c, f[c]])), feita: !!f.feita }));
  // um item por linha: o arquivo fica legível e fácil de comparar
  return `{"formato":"${FORMATO}","versao":1,"itens":[\n${itens.map(i => JSON.stringify(i)).join(',\n')}\n]}\n`;
}

// confere e limpa os campos de uma funcionalidade, do arquivo ou do modal. erro(mensagem) monta o erro de quem chamou
export const MAX = { titulo: 200, descricao: 2000, ajuda: 2000, departamento: 60 };
function validar(i, erro) {
  const nivel = v => Number.isInteger(v) && v >= 1 && v <= 10, NOMES = { titulo: 'título', descricao: 'descrição', ajuda: 'como ajuda', departamento: 'departamento' };
  const texto = k => { const v = typeof i[k] === 'string' ? i[k].trim() : ''; if (v.length > MAX[k]) throw erro(`“${NOMES[k]}” passa de ${MAX[k]} caracteres`); return v; };
  const f = { titulo: texto('titulo'), descricao: texto('descricao'), importancia: i.importancia, urgencia: i.urgencia ?? null, complexidade: i.complexidade ?? null, ajuda: texto('ajuda'), departamento: texto('departamento') };
  if (!f.titulo || !f.descricao) throw erro('falta o título ou a descrição');
  if (!nivel(f.importancia) || (f.urgencia !== null && !nivel(f.urgencia))) throw erro('importância e urgência vão de 1 a 10');
  if (f.complexidade !== null && !Object.hasOwn(COMPLEXIDADE, f.complexidade)) throw erro('complexidade deve ser B, M ou A');
  return f;
}

function ler(texto) {
  let d; try { d = JSON.parse(texto.replace(/^\uFEFF/, '')); } catch { throw new AuthError(400, 'O arquivo não é um JSON válido.'); }
  if (d?.formato !== FORMATO || !Array.isArray(d.itens)) throw new AuthError(400, 'Este não é um arquivo de funcionalidades. Use um gerado pelo botão Exportar.');
  if (d.versao !== 1) throw new AuthError(400, 'O arquivo é de uma versão mais nova do sistema.');
  if (d.itens.length > MAX_ITENS) throw new AuthError(400, `O arquivo tem mais de ${MAX_ITENS} funcionalidades.`);
  return d.itens.map((i, n) => {
    const erro = m => new AuthError(400, `Funcionalidade ${n + 1} do arquivo: ${m}.`);
    if (!i || typeof i !== 'object') throw erro('formato inválido');
    if (!COM_PAINEL.includes(i.ferramenta)) throw erro(`ferramenta desconhecida (“${String(i.ferramenta).slice(0, 40)}”)`);
    return { ferramenta: i.ferramenta, ...validar(i, erro), feita: i.feita === true };
  });
}

/* ---------- repetidas ---------- */
// Duas são a mesma quando o título ou a descrição é igual, sem contar maiúsculas, acentos e pontuação
const chave = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() || s;
const LIGACAO = new Set('a o as os de da do das dos e em no na nos nas para por com sem um uma que ao cada ou se'.split(' '));
const palavras = s => new Set(chave(s).split(' ').filter(p => !LIGACAO.has(p)).map(p => p.replace(/s$/, '')));
const semelhanca = (a, b) => { let n = 0; for (const p of a) if (b.has(p)) n++; return 2 * n / (a.size + b.size || 1); };   // 0 a 1
const marcas = f => ({ t: chave(f.titulo), d: chave(f.descricao), pt: palavras(f.titulo), pd: palavras(f.descricao) });
// Reescrita com outras palavras: exige semelhança no título E na descrição. Na lista atual, o par de ideias diferentes mais parecido soma 1,26
const parecidas = (a, b) => { const t = semelhanca(a.pt, b.pt); return t >= 0.5 && t + semelhanca(a.pd, b.pd) >= 1.5; };

// Decide o destino de cada item de uma ferramenta: { f, linha } (linha = a que ele atualiza, ou nula se é nova) ou { f, de, motivo } (repetida, fica de fora)
function comparar(itens, linhas) {
  const titulos = new Map(), descricoes = new Map(), fora = [], ficam = [];
  for (const f of itens) {   // repetida dentro do próprio arquivo: vale a primeira
    const m = marcas(f), pt = titulos.get(m.t), a = pt || descricoes.get(m.d);
    if (a) { a.f.feita ||= f.feita; fora.push({ f, de: a.f.titulo, motivo: pt ? 'mesmo título' : 'mesma descrição' }); continue; }
    const x = { f, m, linha: null }; titulos.set(m.t, x); descricoes.set(m.d, x); ficam.push(x);
  }
  const la = linhas.map(l => ({ l, m: marcas(l), dono: null })), por = k => { const r = new Map(); for (const x of la) r.set(x.m[k], [...(r.get(x.m[k]) || []), x]); return r; }, porT = por('t'), porD = por('d');
  const liga = (x, c) => { if (c) { c.dono = x; x.linha = c.l; x.par = c; } };
  for (const x of ficam) { const c = porT.get(x.m.t) || []; liga(x, c.find(y => y.l.titulo === x.f.titulo) || c[0]); }   // o título manda; a descrição só decide depois, entre as que sobraram
  const aceitos = [];
  for (const x of ficam) {
    const c = (porD.get(x.m.d) || []).find(y => !y.dono);
    if (c && x.linha && chave(x.linha.descricao) !== x.m.d) { x.par.dono = null; fora.push({ f: x.f, de: c.l.titulo, motivo: 'mesma descrição' }); continue; }   // atualizar deixaria duas com a mesma descrição
    if (!x.linha) liga(x, c);
    aceitos.push(x);
  }
  // as novas ainda passam pela comparação por semelhança, com o que vai ficar no banco
  const base = [...la.filter(y => !y.dono).map(y => ({ m: y.m, titulo: y.l.titulo })), ...aceitos.filter(x => x.linha).map(x => ({ m: x.m, titulo: x.f.titulo }))], destino = [];
  for (const x of aceitos) {
    const p = !x.linha && base.find(b => parecidas(x.m, b.m));
    if (p) { fora.push({ f: x.f, de: p.titulo, motivo: 'título e descrição muito parecidos com os' }); continue; }
    if (!x.linha) base.push({ m: x.m, titulo: x.f.titulo });
    destino.push(x);
  }
  return { destino, fora };
}

// Inclui as novas e atualiza as que já existem na mesma ferramenta; as repetidas ficam de fora e voltam listadas. Nunca apaga nem desmarca uma que já esteja feita.
// previa: só conta o que mudaria
export function importar(texto, previa = false) {
  const itens = ler(texto); trazerAntigas();
  return tx(() => {
    const ins = db.prepare(`INSERT INTO funcionalidades (ferramenta, ${COLUNAS.join(', ')}, feita) VALUES (?, ${COLUNAS.map(() => '?').join(', ')}, ?)`), upd = db.prepare(`UPDATE funcionalidades SET ${COLUNAS.map(c => `${c} = ?`).join(', ')}, feita = ? WHERE id = ?`);
    return COM_PAINEL.map(id => {
      const c = { id, nome: nomeDe(id), novas: 0, atualizadas: 0, iguais: 0 };
      const { destino, fora } = comparar(itens.filter(f => f.ferramenta === id), db.prepare('SELECT * FROM funcionalidades WHERE ferramenta = ? ORDER BY id').all(id));
      for (const { f, linha: a } of destino) {
        const valores = COLUNAS.map(k => f[k]), feita = f.feita || a?.feita ? 1 : 0;
        const tipo = !a ? 'novas' : feita !== a.feita || COLUNAS.some(k => a[k] !== f[k]) ? 'atualizadas' : 'iguais'; c[tipo]++;
        if (previa || tipo === 'iguais') continue;
        if (a) upd.run(...valores, feita, a.id); else ins.run(id, ...valores, feita);
      }
      return { ...c, repetidas: fora.map(x => ({ titulo: x.f.titulo, de: x.de, motivo: x.motivo })) };
    });
  });
}

// Biblioteca de vídeos da Academy, hospedada na Bunny: enviar, editar, trocar o arquivo, apagar e atribuir às aulas.
// Uma pasta por Academy e uma por curso. O arquivo vai do navegador direto para a Bunny; aqui ficam o cadastro, as assinaturas e a situação de cada vídeo.
import { db, tx } from './db.js';
import { AuthError } from './auth.js';
import * as bunny from './bunny.js';
import { acessoAula, areaDoItem, bad, missing, trilha, trocouVideo, um, updateItem } from './membros.js';
import { areaDe, areaPedida, gere } from './membros-areas.js';
import { EXT_VIDEO, MAX, MAX_VIDEO } from './membros-core.js';

const linha = id => db.prepare('SELECT * FROM membros_videos WHERE id = ?').get(Number(id));
const meu = (user, id) => { const v = linha(id); if (!v || !gere(user, v.area_id)) throw missing(); return v; };
const aulasCom = v => db.prepare(`SELECT a.id, a.titulo, a.duracao, k.id AS curso, k.titulo AS curso_titulo FROM membros_aulas a JOIN membros_modulos m ON m.id = a.pai_id JOIN membros_categorias c ON c.id = m.pai_id JOIN membros_cursos k ON k.id = c.pai_id
  WHERE a.provedor = 'bunny' AND a.video_id = ? ORDER BY a.id`).all(idNaAula(v.guid));
const idNaAula = guid => bunny.linkDe(guid).split('/').slice(-2).join('/');   // biblioteca/vídeo, como lerVideo devolve
const umaLinha = v => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX.titulo);
const cursoDe = (id, area) => { if (!id) return null; if (!um('curso', id) || areaDoItem('curso', id) !== area) throw bad('Curso inválido'); return Number(id); };

/* ---------- pastas na Bunny: "Academy" e "Academy / Curso" ---------- */
const g = (globalThis.__mmVideos ??= { filas: new Map(), conferidas: new Set(), vigia: null, volta: 0 });
// um por vez para a mesma chave: cinco envios juntos não criam cinco pastas iguais
function emFila(chave, fn) { const p = (g.filas.get(chave) || Promise.resolve()).catch(() => {}).then(fn); g.filas.set(chave, p); return p; }
const pasta = (area, curso) => emFila(`pasta ${area}/${curso ?? 0}`, async () => {
  const nome = [areaDe(area)?.nome, curso && um('curso', curso)?.titulo].filter(Boolean).join(' / '), chave = [area, curso ?? 0];
  const p = db.prepare('SELECT * FROM membros_video_pastas WHERE area_id = ? AND curso_id = ?').get(...chave);
  // a primeira vez depois de ligar o servidor confere se ninguém apagou a pasta no painel da Bunny
  if (p && (g.conferidas.has(p.colecao) || await bunny.verPasta(p.colecao))) {
    g.conferidas.add(p.colecao);
    if (p.nome !== nome) { await bunny.renomearPasta(p.colecao, nome); db.prepare('UPDATE membros_video_pastas SET nome = ? WHERE area_id = ? AND curso_id = ?').run(nome, ...chave); }
    return p.colecao;
  }
  const colecao = await bunny.criarPasta(nome); g.conferidas.add(colecao);
  db.prepare('INSERT OR REPLACE INTO membros_video_pastas (area_id, curso_id, colecao, nome) VALUES (?,?,?,?)').run(...chave, colecao, nome);
  return colecao;
});
// deixa a Bunny como o sistema está: curso renomeado, vídeo que mudou de curso, vídeo sem curso que ganhou uma aula. Se falhar, a próxima visita à biblioteca tenta de novo
const arrumar = area => emFila(`arrumar ${area}`, async () => {
  for (const v of db.prepare('SELECT * FROM membros_videos WHERE area_id = ? AND curso_id IS NULL').all(area)) { const a = aulasCom(v)[0]; if (a) db.prepare('UPDATE membros_videos SET curso_id = ? WHERE id = ?').run(a.curso, v.id); }
  const pastas = new Map();
  for (const v of db.prepare('SELECT * FROM membros_videos WHERE area_id = ?').all(area)) {
    const k = v.curso_id ?? 0; if (!pastas.has(k)) pastas.set(k, await pasta(area, v.curso_id));
    if (v.colecao !== pastas.get(k)) { await bunny.mudarVideo(v.guid, v.titulo, pastas.get(k)); db.prepare('UPDATE membros_videos SET colecao = ? WHERE id = ?').run(pastas.get(k), v.id); }
  }
}).catch(e => console.error('pastas de vídeo:', e.message));

/* ---------- apagar na Bunny: entra na lista junto com a exclusão no banco e só sai quando a Bunny confirma ---------- */
const jogarFora = guid => db.prepare('INSERT OR IGNORE INTO membros_videos_lixo (guid) VALUES (?)').run(guid);
async function esvaziar() {
  for (const { guid } of db.prepare('SELECT guid FROM membros_videos_lixo').all()) {
    try { await bunny.apagarVideo(guid); db.prepare('DELETE FROM membros_videos_lixo WHERE guid = ?').run(guid); } catch { break; }
  }
  if (pendente()) vigiar();
}
// a Academy vai ser excluída: os vídeos dela saem da Bunny. Chamar antes de apagar a linha dela; a função devolvida começa a limpeza
export function aposentar(area) { for (const v of db.prepare('SELECT guid FROM membros_videos WHERE area_id = ?').all(area)) jogarFora(v.guid); return () => { if (bunny.ligada()) esvaziar().catch(() => {}); }; }

/* ---------- situação: enviando → processando → pronto | erro ---------- */
const MOTIVO = { 5: 'A Bunny não conseguiu converter este arquivo. Confira se ele abre no seu computador e troque o arquivo.', 6: 'O envio falhou. Troque o arquivo para enviar de novo.' };
// em pé ou deitado. Vídeo de celular pode vir gravado de lado, com a rotação à parte
const formatoDe = b => { if (!(b?.width && b?.height)) return ''; const [l, a] = Math.abs(b.rotation || 0) % 180 === 90 ? [b.height, b.width] : [b.width, b.height]; return a > l ? '9:16' : '16:9'; };
async function conferir(id) {
  const antes = linha(id); if (!antes) return;
  const b = await bunny.verVideo(antes.guid), v = linha(id); if (!v || v.guid !== antes.guid) return;   // mudou enquanto a Bunny respondia
  const s = b?.status, situacao = !b || MOTIVO[s] ? 'erro' : s === 0 ? v.situacao : s >= 4 ? 'pronto' : 'processando';
  tx(() => {
    db.prepare('UPDATE membros_videos SET situacao = ?, erro = ?, encode = ?, duracao = ?, miniatura = ?, formato = ? WHERE id = ?')
      .run(situacao, !b ? 'Este vídeo não existe mais na Bunny. Troque o arquivo para enviar de novo.' : MOTIVO[s] || '', b?.encodeProgress || 0, b?.length || v.duracao, b?.thumbnailFileName || '', formatoDe(b) || v.formato, v.id);
    if (situacao !== 'pronto') return;
    const novo = linha(v.id); if (novo.substitui) return trocar(novo);
    // a duração certa é a da Bunny: a primeira veio do navegador ou foi digitada
    if (novo.duracao) db.prepare("UPDATE membros_aulas SET duracao = ? WHERE provedor = 'bunny' AND video_id = ?").run(novo.duracao, idNaAula(novo.guid));
  });
}
// vídeos de antes da coluna `formato`: completa em segundo plano, uma vez por vida do servidor. Só grava o formato, sem mexer na situação do vídeo
export async function completarFormatos() {
  if (g.formatos || !bunny.ligada()) return;
  g.formatos = true;
  const faltam = db.prepare("SELECT id, guid FROM membros_videos WHERE formato = '' AND situacao = 'pronto'").all();
  try { while (faltam.length) await Promise.all(faltam.splice(0, 8).map(async v => { const f = formatoDe(await bunny.verVideo(v.guid)); if (f) db.prepare('UPDATE membros_videos SET formato = ? WHERE id = ? AND guid = ?').run(f, v.id, v.guid); })); }
  catch (e) { console.error('formato dos vídeos:', e.message); setTimeout(() => { g.formatos = false; }, 600000).unref(); }   // a Bunny falhou: tenta de novo mais tarde
}
// o arquivo novo ficou pronto: assume o lugar do antigo em todas as aulas, e só então o antigo é apagado
function trocar(novo) {
  const velho = linha(novo.substitui), aulas = aulasCom(velho);
  jogarFora(velho.guid); db.prepare('DELETE FROM membros_videos WHERE id = ?').run(novo.id);
  const k = ['guid', 'colecao', 'arquivo', 'tamanho', 'duracao', 'situacao', 'erro', 'encode', 'miniatura', 'formato'];
  db.prepare(`UPDATE membros_videos SET ${k.map(c => `${c} = ?`).join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(...k.map(c => novo[c]), velho.id);
  for (const a of aulas) {
    db.prepare('UPDATE membros_aulas SET video_url = ?, video_id = ?, duracao = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(bunny.linkDe(novo.guid), idNaAula(novo.guid), novo.duracao || a.duracao, a.id);
    trocouVideo(a.id, a.duracao, novo.duracao);
  }
}
// acompanha sozinho, mesmo com a tela fechada, enquanto houver o que esperar: a conversão, a cada 10 s; o envio que ninguém avisou que acabou e a exclusão pendente, a cada minuto
const ANDANDO = "situacao = 'processando'", ENVIANDO = "situacao = 'enviando' AND created_at > datetime('now', '-3 days')";
const pendente = () => !!db.prepare(`SELECT 1 FROM membros_videos WHERE ${ANDANDO} OR (${ENVIANDO}) UNION ALL SELECT 1 FROM membros_videos_lixo LIMIT 1`).get();
function vigiar() {
  if (g.vigia || !bunny.ligada()) return;
  g.vigia = setTimeout(async () => {
    const devagar = ++g.volta % 6 === 0;
    try {
      const ids = db.prepare(`SELECT id FROM membros_videos WHERE ${ANDANDO}${devagar ? ` OR (${ENVIANDO})` : ''}`).all().map(r => r.id);
      while (ids.length) await Promise.allSettled(ids.splice(0, 8).map(conferir));
      if (devagar || db.prepare('SELECT 1 FROM membros_videos_lixo LIMIT 1').get()) for (const { guid } of db.prepare('SELECT guid FROM membros_videos_lixo LIMIT 50').all()) { await bunny.apagarVideo(guid); db.prepare('DELETE FROM membros_videos_lixo WHERE guid = ?').run(guid); }
    } catch (e) { console.error('vídeos:', e.message); }
    g.vigia = null; if (pendente()) vigiar();
  }, 10000);
  g.vigia.unref?.();
}
if (pendente()) vigiar();   // o servidor reiniciou no meio

/* ---------- o que a tela vê ---------- */
const ver = v => ({
  id: v.id, titulo: v.titulo, arquivo: v.arquivo, tamanho: v.tamanho, duracao: v.duracao, situacao: v.situacao, erro: v.erro, encode: v.encode, curso: v.curso_id, link: bunny.linkDe(v.guid),
  miniatura: v.situacao === 'pronto' ? bunny.miniaturaDe(v.guid, v.miniatura) : null, aulas: aulasCom(v).map(a => ({ id: a.id, titulo: a.titulo, curso: a.curso_titulo })),
});
export function listVideos(user, pedida) {
  const area = areaPedida(user, pedida); if (!bunny.ligada()) return { ligada: false, videos: [] };
  if (pendente()) vigiar();
  arrumar(area);
  const todos = db.prepare('SELECT * FROM membros_videos WHERE area_id = ? ORDER BY id').all(area), trocas = new Map(todos.filter(v => v.substitui).map(v => [v.substitui, v]));
  return { ligada: true, videos: todos.filter(v => !v.substitui).map(v => { const t = trocas.get(v.id); return { ...ver(v), troca: t ? { id: t.id, arquivo: t.arquivo, tamanho: t.tamanho, situacao: t.situacao, erro: t.erro, encode: t.encode } : null }; }) };
}

/* ---------- enviar ---------- */
const envio = v => ({ id: v.id, titulo: v.titulo, link: bunny.linkDe(v.guid), duracao: v.duracao, envio: bunny.assinarEnvio(v.guid) });
// b: { arquivo, tamanho, duracao? } e o destino: { area, curso? }, { modulo } (a aula que está sendo preenchida ali) ou { substitui } (arquivo novo para um vídeo que já existe)
export async function novoVideo(user, b) {
  const arquivo = String(b.arquivo ?? '').split(/[\\/]/).pop().trim().slice(0, 255), tamanho = Number(b.tamanho), duracao = Math.round(Number(b.duracao) || 0);
  if (!EXT_VIDEO.includes(arquivo.split('.').pop().toLowerCase())) throw bad(`“${arquivo}” não é um vídeo aceito. Use ${EXT_VIDEO.slice(0, 6).join(', ').toUpperCase()}`);
  if (!(Number.isSafeInteger(tamanho) && tamanho > 0 && tamanho <= MAX_VIDEO)) throw bad(`“${arquivo}” está vazio ou é grande demais`);
  const velho = b.substitui ? meu(user, b.substitui) : null; if (velho?.substitui) throw bad('Este vídeo já é uma troca em andamento');
  let area, curso;
  if (velho) { area = velho.area_id; curso = velho.curso_id; }
  else if (b.modulo) { area = areaDoItem('modulo', b.modulo); if (!area || !gere(user, area)) throw missing(); curso = trilha('aula', Number(b.modulo)).find(([n]) => n === 'curso')[1].id; }
  else { area = areaPedida(user, b.area); curso = cursoDe(b.curso, area); }
  const titulo = velho?.titulo || umaLinha(arquivo.replace(/\.[^.]+$/, '').replace(/_+/g, ' ')) || 'Vídeo';
  const colecao = await pasta(area, curso), guid = await bunny.criarVideo(titulo, colecao);
  try {
    const id = tx(() => {
      if (velho) for (const t of db.prepare('SELECT id, guid FROM membros_videos WHERE substitui = ?').all(velho.id)) { jogarFora(t.guid); db.prepare('DELETE FROM membros_videos WHERE id = ?').run(t.id); }
      return Number(db.prepare('INSERT INTO membros_videos (area_id, curso_id, substitui, guid, colecao, titulo, arquivo, tamanho, duracao) VALUES (?,?,?,?,?,?,?,?,?)')
        .run(area, curso, velho?.id ?? null, guid, colecao, titulo, arquivo, tamanho, duracao > 0 && duracao <= 86400 ? duracao : 0).lastInsertRowid);
    });
    vigiar(); return envio(linha(id));
  } catch (e) { jogarFora(guid); vigiar(); throw e; }
}
// assinatura nova para continuar um envio interrompido
export function continuar(user, id) { const v = meu(user, id); if (v.situacao !== 'enviando') throw new AuthError(409, 'Este vídeo já foi enviado'); return envio(v); }
// o navegador terminou de enviar
export function concluido(user, id) {
  const v = meu(user, id); if (v.situacao === 'enviando') db.prepare("UPDATE membros_videos SET situacao = 'processando' WHERE id = ?").run(v.id);
  vigiar();
}

/* ---------- editar e apagar ---------- */
export async function editar(user, id, b) {
  const v = meu(user, id), titulo = b.titulo === undefined ? v.titulo : umaLinha(b.titulo), curso = b.curso === undefined ? v.curso_id : cursoDe(b.curso, v.area_id); if (!titulo) throw bad('Informe o título');
  const colecao = await pasta(v.area_id, curso); await bunny.mudarVideo(v.guid, titulo, colecao);
  db.prepare('UPDATE membros_videos SET titulo = ?, curso_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? OR substitui = ?').run(titulo, curso, v.id, v.id);
  db.prepare('UPDATE membros_videos SET colecao = ? WHERE guid = ?').run(colecao, v.guid);
  return ver(linha(v.id));
}
// emUso: a pessoa já viu em quais aulas ele está. Elas ficam sem vídeo
export async function apagar(user, id, emUso) {
  const v = meu(user, id), aulas = aulasCom(v);
  if (aulas.length && !emUso) throw new AuthError(409, `Este vídeo está em ${aulas.length === 1 ? `“${aulas[0].titulo}”` : `${aulas.length} aulas`}. Atualize a página e confirme de novo.`);
  tx(() => {
    for (const a of aulas) { db.prepare("UPDATE membros_aulas SET video_url = '', provedor = NULL, video_id = NULL, duracao = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(a.id); trocouVideo(a.id, a.duracao, 0); }
    for (const t of db.prepare('SELECT guid FROM membros_videos WHERE id = ? OR substitui = ?').all(v.id, v.id)) jogarFora(t.guid);
    db.prepare('DELETE FROM membros_videos WHERE id = ?').run(v.id);   // a troca em andamento sai junto
  });
  await esvaziar();
}

/* ---------- atribuir ---------- */
// pares: [{ aula, video }]. Tudo ou nada
export function atribuir(user, b) {
  const area = areaPedida(user, b.area), pares = Array.isArray(b.pares) ? b.pares : []; if (!pares.length || pares.length > 500) throw bad('Escolha de 1 a 500 aulas');
  tx(() => {
    for (const p of pares) {
      const v = linha(p.video), a = um('aula', p.aula); if (!v || v.area_id !== area || v.substitui || !a || areaDoItem('aula', a.id) !== area) throw bad('Uma das aulas ou um dos vídeos não existe mais. Atualize a página.');
      if (!['processando', 'pronto'].includes(v.situacao)) throw bad(`“${v.titulo}” ainda não foi enviado por completo`);
      if (!v.duracao) throw bad(`“${v.titulo}” ainda está sendo processado e não tem a duração. Espere alguns minutos.`);
      updateItem('aula', a.id, { video_url: bunny.linkDe(v.guid) });
    }
  });
  arrumar(area);
  return { aulas: pares.length };
}

/* ---------- assistir ---------- */
const abrir = v => { if (v?.situacao !== 'pronto') throw new AuthError(409, v && v.situacao !== 'erro' ? 'Este vídeo ainda está sendo processado. Volte em alguns minutos.' : 'Este vídeo não está disponível no momento.'); return { url: bunny.assinarPlayer(v.guid) }; };
export const playerDoVideo = (user, id) => abrir(meu(user, id));
// o aluno: só quem pode abrir a aula recebe o endereço assinado
export function playerDaAula(user, id) { const a = acessoAula(user, id); if (a.provedor !== 'bunny') throw missing(); return abrir(db.prepare('SELECT * FROM membros_videos WHERE guid = ?').get(a.video_id.split('/')[1])); }

// Enviar para o Kanban: um tópico do mapa ou um roadmap vira um card vinculado a ele.
// O texto é copiado no momento do envio; depois cada lado segue editável por conta própria, e o vínculo mostra a etapa na origem e a origem no card.
import fs from 'node:fs';
import { db, getProject, projectRole } from './db.js';
import { AuthError } from './auth.js';
import { LIMITS, absPath, getContent } from './conteudo.js';
import { getItem } from './roadmap.js';
import { createCard, listLinks } from './kanban.js';
import { TAGS_MAX, TAG_LETRAS, TITULO_MAX } from './kanban-core.js';

const bad = msg => new AuthError(400, msg);
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const paragrafos = s => String(s || '').split(/\n+/).map(l => l.trim()).filter(Boolean).map(l => `<p>${esc(l)}</p>`).join('');
const umaLinha = s => String(s || '').replace(/\s+/g, ' ').trim();
// título do card; se não couber, o texto inteiro vai para a descrição
const titular = s => { const t = umaLinha(s); return t.length > TITULO_MAX ? [`${t.slice(0, TITULO_MAX - 1).trim()}…`, paragrafos(t)] : [t, '']; };
function tagsDe(lista) {
  const r = [];
  for (const x of lista) { const t = umaLinha(x).slice(0, TAG_LETRAS).trim(); if (t && r.length < TAGS_MAX && !r.some(y => y.toLowerCase() === t.toLowerCase())) r.push(t); }
  return r;
}

function doMapa(user, b) {
  const pid = Number(b.projeto), papel = projectRole(user.id, pid);
  if (!papel) throw new AuthError(404, 'não encontrado');
  if (papel === 'viewer') throw new AuthError(403, 'Você tem acesso somente de leitura neste mapa');
  const { nodes } = getProject(pid), n = nodes.find(x => x.id === String(b.no)); if (!n) throw new AuthError(404, 'O tópico não existe mais no mapa');
  const c = getContent(pid, n.id), [titulo, sobra] = titular(n.text.trim() || c?.titulo || 'Tópico sem texto');
  const filhos = Map.groupBy(nodes.filter(x => x.parent), x => x.parent);
  let resta = 500;   // mapas enormes: a lista para por aqui
  const lista = id => { const l = (filhos.get(id) || []).filter(() => resta-- > 0); return l.length ? `<ul>${l.map(x => `<li>${esc(x.text || '…')}${lista(x.id)}</li>`).join('')}</ul>` : ''; };
  const sub = b.subtopicos ? lista(n.id) : '';
  return {
    dados: {
      titulo, tags: tagsDe((c?.palavras_chave || '').split(',')),
      descricao: [sobra, c?.titulo && umaLinha(c.titulo) !== umaLinha(n.text) && `<h3>${esc(c.titulo)}</h3>`, paragrafos(c?.descricao), c?.corpo, sub && `<h3>Subtópicos</h3>${sub}`].filter(Boolean).join(''),
    },
    arquivos: c?.arquivos || [], origem: { tipo: 'mapa', project_id: pid, node_id: n.id },
  };
}
function doRoadmap(user, b) {
  const i = getItem(user.id, b.item), [titulo, sobra] = titular(i.titulo.trim() || 'Roadmap sem título');   // getItem só devolve o que é do usuário
  const cat = i.categoria_id && db.prepare('SELECT nome FROM roadmap_categorias WHERE id = ?').get(i.categoria_id)?.nome;
  const specs = [['Formato', i.formato], ['Duração', i.duracao], ['Público-alvo', i.publico], ['Objetivo', i.objetivo], ['Tom de voz', i.tom]].filter(([, v]) => v.trim());
  return {
    dados: {
      titulo, tags: tagsDe([cat]), data_vencimento: i.data,
      descricao: [
        sobra, paragrafos(i.resumo),
        specs.length && `<ul>${specs.map(([k, v]) => `<li><b>${k}:</b> ${esc(v.trim())}</li>`).join('')}</ul>`,
        i.briefing.trim() && `<h3>Especificações</h3>${paragrafos(i.briefing)}`,
        b.roteiro && i.conteudo && `<h2>Roteiro</h2>${i.conteudo}`,
        i.links.length && `<h3>Links</h3><ul>${i.links.map(l => `<li><a href="${esc(l.url)}">${esc(l.titulo || l.url)}</a></li>`).join('')}</ul>`,
      ].filter(Boolean).join(''),
    },
    arquivos: db.prepare("SELECT nome, caminho, tamanho FROM roadmap_arquivos WHERE item_id = ? AND tipo != 'video' ORDER BY id").all(i.id), origem: { tipo: 'roadmap', item_id: i.id },   // o Kanban não aceita vídeos: eles não são copiados
  };
}

// b: { quadro, status, tipo: 'mapa' | 'roadmap', projeto + no | item, subtopicos?, roteiro?, anexos? (booleanos) } → o vínculo criado, como em listLinks
export function enviar(user, b) {
  if (b.tipo !== 'mapa' && b.tipo !== 'roadmap') throw bad('origem inválida');
  const { dados, arquivos, origem } = b.tipo === 'mapa' ? doMapa(user, b) : doRoadmap(user, b), files = [];
  if (dados.descricao.length > LIMITS.corpo) throw bad(`O texto passa de ${LIMITS.corpo / 1024} KB, o limite do card. ${b.tipo === 'roadmap' ? 'Desmarque “Incluir o roteiro completo”.' : 'Desmarque os subtópicos ou reduza o conteúdo do tópico.'}`);
  if (b.anexos) {
    if (arquivos.reduce((s, a) => s + a.tamanho, 0) > LIMITS.porEnvio) throw bad(`Os anexos passam de ${LIMITS.porEnvio / 1024 / 1024} MB. Desmarque “Copiar os anexos”.`);
    for (const a of arquivos) {
      try { files.push({ name: a.nome, buf: fs.readFileSync(absPath(a.caminho)) }); }
      catch { throw bad(`O anexo “${a.nome}” não foi encontrado no servidor. Desmarque “Copiar os anexos”.`); }
    }
  }
  const c = createCard(user, b.quadro, { ...dados, status: b.status }, files, origem);
  return listLinks(user.id, origem.item_id ? { item: origem.item_id } : { mapa: origem.project_id }).find(l => l.card_id === c.id);
}

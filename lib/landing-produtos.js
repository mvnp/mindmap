// Produtos do catálogo dentro das landing pages: <div data-lp-produto="ID"> vira o cartão do produto a cada visita, com o preço, a oferta e o checkout de agora.
// Só aparece produto que o dono da página administra: o das Academies dele ou, para o master, qualquer um.
import { db } from './db.js';
import { userDe } from './auth.js';
import { esc, LUGAR_PRODUTO } from './landing-core.js';
import { gere } from './membros-areas.js';
import { getProduto, listProdutos } from './membros-produtos.js';
import { acessoTexto, diaBR, precoDe, reais } from './membros-core.js';
import { nomeFerramenta } from './ferramentas.js';

const titulos = ids => ids.map(id => db.prepare('SELECT titulo FROM membros_cursos WHERE id = ?').get(id)?.titulo).filter(Boolean);
const ver = p => ({ id: p.id, titulo: p.titulo, resumo: p.resumo, sistema: nomeFerramenta(p.sistema), preco: reais(precoDe(p).final), cheio: precoDe(p).vale ? reais(p.preco) : '', ativo: !!p.ativo, cursos: titulos(p.cursos), caracteristicas: p.caracteristicas, checkout: p.checkout });
export const produtosDe = user => listProdutos().filter(p => gere(user, p.area_id)).map(ver);

// o produto, se a página pode mostrá-lo: { p, motivo? }. motivo: por que o visitante não o vê
function doDono(uid, id) {
  let p; try { p = getProduto(id); } catch { return { motivo: 'Este produto não existe mais.' }; }
  if (!gere(userDe(uid), p.area_id)) return { motivo: 'Este produto não existe mais.' };
  return p.ativo ? { p } : { p, motivo: 'Este produto está inativo: os visitantes não o veem.' };
}
export const usados = secoes => [...new Set(secoes.filter(s => s.ativo).flatMap(s => [...s.html.matchAll(LUGAR_PRODUTO)].map(m => Number(m[1]))))];
// a capa que um visitante pode baixar: só de produto à venda que a página mostra
export function capaPublica(pagina, secoes, id) { if (!usados(secoes).includes(Number(id))) return null; const { p, motivo } = doDono(pagina.user_id, id); return !motivo && p.headline ? db.prepare('SELECT * FROM membros_arquivos WHERE id = ?').get(p.headline.id) : null; }

// põe os cartões no lugar. capa(produto): endereço da imagem · previa: o dono vê por que um produto não aparece
export function comProdutos(html, pagina, { capa, previa }) {
  return html.replace(LUGAR_PRODUTO, (tag, id) => {
    const { p, motivo } = doDono(pagina.user_id, id);
    if (motivo) return previa ? `${tag}<p class="lp-prod-x">${esc(motivo)}</p>` : `${tag.slice(0, -1)} hidden>`;
    const v = precoDe(p), cursos = titulos(p.cursos);
    const lista = [...(cursos.length > 1 ? cursos.map(c => [c, '']) : []), ...p.caracteristicas.map(c => [c.nome, c.valor])];
    return `${tag}<div class="lp-prod">${p.headline ? `<div class="lp-prod-i"><img src="${esc(capa(p))}" alt="" loading="lazy"></div>` : ''}<div class="lp-prod-c">${p.selo ? `<span class="lp-prod-s">${esc(p.selo)}</span>` : ''}<h3>${esc(p.titulo)}</h3>${p.resumo ? `<p>${esc(p.resumo)}</p>` : ''}
${lista.length ? `<ul>${lista.map(([n, x]) => `<li>${x ? `<b>${esc(n)}:</b> ${esc(x)}` : esc(n)}</li>`).join('')}</ul>` : ''}
<div class="lp-prod-p">${v.vale ? `<s>${esc(reais(v.cheio))}</s> ` : ''}<strong>${esc(reais(v.final))}</strong>${p.condicao && !v.venceu ? `<span>${esc(p.condicao)}</span>` : ''}${v.fim ? `<small>Oferta até ${esc(diaBR(p.oferta_fim))} às ${esc(p.oferta_fim.slice(11))}</small>` : ''}<small>${esc(acessoTexto(p.acesso_dias))}${p.garantia_dias ? ` · Garantia de ${p.garantia_dias} ${p.garantia_dias === 1 ? 'dia' : 'dias'}` : ''}</small></div>
${p.checkout ? `<a class="lp-prod-b" href="${esc(p.checkout)}" target="_blank" rel="noopener">Comprar</a>` : ''}</div></div>`;
  });
}

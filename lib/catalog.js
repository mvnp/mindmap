// Catalog (só do master): os produtos de todo o ecossistema, os das Academies e os que liberam uma ferramenta, com o que cada um vendeu.
import { db } from './db.js';
import { listCompras } from './compras.js';
import { listProdutos } from './membros-produtos.js';

export function catalogo(user) {
  const areas = new Map(db.prepare('SELECT id, nome FROM membros_areas').all().map(a => [a.id, a.nome])), compras = listCompras(user);
  const vendas = Map.groupBy(compras.filter(c => c.ativo), c => c.produto_id);
  return {
    produtos: listProdutos().map(p => ({ id: p.id, titulo: p.titulo, resumo: p.resumo, sistema: p.sistema, area: p.area_id, academy: areas.get(p.area_id) || '', preco: p.preco, desconto: p.desconto, desconto_tipo: p.desconto_tipo, oferta_fim: p.oferta_fim,
      acesso_dias: p.acesso_dias, checkout: p.checkout, cursos: p.cursos, caracteristicas: p.caracteristicas, ativo: !!p.ativo, headline: p.headline?.id ?? null, vendas: vendas.get(p.id)?.length || 0 })),
    compras: compras.map(c => ({ ...c, academy: areas.get(c.area_id) || '' })),
  };
}

// Kanban: o que servidor e navegador usam igual (etapas, prioridades, tags e nomes).
export const COLUNAS = [
  { key: 'backlog', nome: 'Backlog', cor: '#6c757d', d: 'M3 13l3-8h12l3 8v6H3zM3 13h5l1.5 3h5L16 13h5' },
  { key: 'fazer', nome: 'A fazer', cor: '#17a2b8', d: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01' },
  { key: 'andamento', nome: 'Em andamento', cor: '#e0a800', d: 'M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16' },
  { key: 'teste', nome: 'Em teste', cor: '#fd7e14', d: 'M9 3h6M10 3v6l-5.5 10a1.4 1.4 0 0 0 1.2 2h12.6a1.4 1.4 0 0 0 1.2-2L14 9V3M7.5 15h9' },
  { key: 'impedimentos', nome: 'Impedimentos', cor: '#dc3545', d: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M5.6 5.6l12.8 12.8' },
  { key: 'concluido', nome: 'Concluído', cor: '#28a745', d: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M8 12l3 3 5-6' },
];
export const PRIORIDADES = [{ nome: 'Baixa', cor: '#1f8038' }, { nome: 'Média', cor: '#117a8b' }, { nome: 'Alta', cor: '#b85607' }, { nome: 'Crítica', cor: '#dc3545' }];
export const TAGS_MAX = 5, TAG_LETRAS = 30, TITULO_MAX = 150, PERIODO_DIAS = 7;

export const coluna = key => COLUNAS.find(c => c.key === key);
export const corPrioridade = p => (PRIORIDADES.find(x => x.nome === p) || PRIORIDADES[1]).cor;

// a mesma tag tem sempre a mesma cor (todas escuras o bastante para texto branco)
const CORES = ['#c0392b', '#b35410', '#8a6a00', '#1e7e45', '#0e7c66', '#2471a3', '#8e44ad', '#c2185b', '#34495e', '#795548'];
export function corTag(tag) {
  let h = 0;
  for (const c of String(tag).toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return CORES[h % CORES.length];
}
export const doisNomes = nome => String(nome || '').trim().split(/\s+/).slice(0, 2).join(' ');
export const iniciais = nome => doisNomes(nome).split(' ').map(p => p.charAt(0)).join('').toUpperCase();

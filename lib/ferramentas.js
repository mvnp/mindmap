// As ferramentas da conta (Mindmap, Roadmap e Kanban) e quem pode abrir cada uma. Sem banco: vale no servidor e no navegador.
export const FERRAMENTAS = [
  { id: 'mindmap', nome: 'Mindmap', href: '/meus-mapas', d: 'M4 12h5M9 12c4 0 3-7 7-7M9 12c4 0 3 7 7 7M9 12h7M16 5h4M16 12h4M16 19h4' },
  { id: 'roadmap', nome: 'Roadmap', href: '/roadmap', d: 'M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h5' },
  { id: 'kanban', nome: 'Kanban', href: '/kanban', d: 'M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v13h-4z' },
];
export const TODAS = FERRAMENTAS.map(f => f.id);
export const nomeFerramenta = id => FERRAMENTAS.find(f => f.id === id)?.nome || id;

// coluna users.ferramentas ("mindmap,kanban") → lista, na ordem do menu. O master acessa todas.
export const ferramentasDe = r => (r.master ? TODAS : TODAS.filter(id => String(r.ferramentas ?? '').split(',').includes(id)));
// user: o usuário público (lib/auth.js), com a lista já pronta
export const pode = (user, id) => user.ferramentas.includes(id);
export const permitidas = user => FERRAMENTAS.filter(f => pode(user, f.id));

// rotas de API que pertencem a uma ferramenta (as demais valem para a conta toda)
const ROTAS = [['/api/projects', 'mindmap'], ['/api/features', 'mindmap'], ['/api/ai/conteudo', 'mindmap'], ['/api/roadmap', 'roadmap'], ['/api/kanban', 'kanban']];
export function ferramentaDaRota(pathname) {
  let p = pathname; try { p = decodeURIComponent(pathname); } catch {}
  return ROTAS.find(([r]) => p === r || p.startsWith(`${r}/`))?.[1] || null;
}

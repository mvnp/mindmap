// As ferramentas da conta (Mindmap, Roadmap, Kanban, Área de membros e Landing Pages) e quem pode abrir cada uma. Sem banco: vale no servidor e no navegador.
export const FERRAMENTAS = [
  { id: 'mindmap', nome: 'Mindmap', href: '/meus-mapas', d: 'M4 12h5M9 12c4 0 3-7 7-7M9 12c4 0 3 7 7 7M9 12h7M16 5h4M16 12h4M16 19h4' },
  { id: 'roadmap', nome: 'Roadmap', href: '/roadmap', d: 'M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h5' },
  { id: 'kanban', nome: 'Kanban', href: '/kanban', d: 'M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v13h-4z' },
  // quem tem esta é ALUNO. acesso: o nome na tela de usuários
  { id: 'membros', nome: 'Membros', acesso: 'Membros (aluno)', href: '/membros', d: 'M3 5h18v12H3zM10 8.5v5l4.5-2.5zM8 21h8' },
  { id: 'landing', nome: 'Landing Pages', href: '/landing-pages', d: 'M3 4h18v16H3zM3 8.5h18M7 12.5h6M7 16h4M16 12.5h2V16h-2z' },
];
// acessos que o master marca em cada conta: as ferramentas e o perfil PROFESSOR, que não é uma ferramenta à parte: administra, dentro de Membros, as áreas em que foi vinculado
export const ACESSOS = [...FERRAMENTAS, { id: 'professor', nome: 'Professor', acesso: 'Professor' }];
export const TODAS = ACESSOS.map(f => f.id);
// o que uma conta nova ganha. Aluno, professor e Landing Pages ficam de fora: o master dá esses acessos (e o professor, o de aluno)
export const PADRAO = ['mindmap', 'roadmap', 'kanban'];
export const nomeFerramenta = id => ACESSOS.find(f => f.id === id)?.nome || id;

// lista solta → acessos válidos, na ordem do menu. Professor sempre abre Membros
export const arrumar = l => TODAS.filter(id => l.includes(id) || (id === 'membros' && l.includes('professor')));
// coluna users.ferramentas ("mindmap,kanban") → lista. O master acessa todas.
export const ferramentasDe = r => (r.master ? TODAS : arrumar(String(r.ferramentas ?? '').split(',')));
// user: o usuário público (lib/auth.js), com a lista já pronta
export const pode = (user, id) => user.ferramentas.includes(id);
export const permitidas = user => FERRAMENTAS.filter(f => pode(user, f.id));

// ao entrar, abre a primeira que a pessoa pode usar, na ordem da lista: Mindmap, Roadmap, Kanban, Membros, Landing Pages. As outras ficam no menu
export const destinoDe = user => permitidas(user)[0]?.href ?? '/meus-mapas';

// rotas de API que pertencem a uma ferramenta (as demais valem para a conta toda)
const ROTAS = [['/api/projects', 'mindmap'], ['/api/features', 'mindmap'], ['/api/ai/conteudo', 'mindmap'], ['/api/roadmap', 'roadmap'], ['/api/kanban', 'kanban'], ['/api/membros', 'membros'], ['/api/landing', 'landing']];
export function ferramentaDaRota(pathname) {
  let p = pathname; try { p = decodeURIComponent(pathname); } catch {}
  return ROTAS.find(([r]) => p === r || p.startsWith(`${r}/`))?.[1] || null;
}

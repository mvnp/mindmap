import { route } from '@/lib/roadmap';
import { listProdutos } from '@/lib/membros-produtos';
import { gere } from '@/lib/membros-areas';
export const dynamic = 'force-dynamic';

// os produtos que a pessoa gere (o master, todos), para liberar o acesso de quem comprou. O cadastro é por /api/membros/itens/produto
export const GET = route(({ user }) => listProdutos().filter(p => gere(user, p.area_id)), { professor: true });

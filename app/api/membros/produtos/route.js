import { route } from '@/lib/roadmap';
import { listProdutos } from '@/lib/membros-produtos';
export const dynamic = 'force-dynamic';

// todos os produtos, para liberar o acesso na tela Usuários. O cadastro é por /api/membros/itens/produto
export const GET = route(() => listProdutos(), { master: true });

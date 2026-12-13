import { route } from '@/lib/roadmap';
import { catalogo } from '@/lib/catalog';
export const dynamic = 'force-dynamic';

// { produtos, compras }: tudo o que o ecossistema vende e vendeu. Gravar um produto é por /api/membros/itens/produto; uma compra, por /api/compras
export const GET = route(({ user }) => catalogo(user), { master: true });

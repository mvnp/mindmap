import { route, reorderItems } from '@/lib/roadmap';
export const dynamic = 'force-dynamic';

// { ids: [...] } na ordem nova; quem não for citado vai para o fim
export const PUT = route(async ({ user, params, body }) => reorderItems(user.id, params.id, (await body()).ids));

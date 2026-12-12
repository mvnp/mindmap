import { route, saveDirectives } from '@/lib/roadmap';
export const dynamic = 'force-dynamic';

// { salvar: [{ id?, grupo, nome, descricao, peso }], remover: [id] } → lista atual
export const PUT = route(async ({ user, params, body }) => saveDirectives(user.id, params.id, await body()));

import { route, importProject } from '@/lib/roadmap';
export const dynamic = 'force-dynamic';

// corpo: o JSON do exportar, sem os anexos (o navegador os envia depois, um a um) → { id, nome, itens: [ids na ordem do arquivo] }
export const POST = route(async ({ user, body }) => importProject(user.id, await body()));

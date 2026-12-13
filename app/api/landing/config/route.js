import { route } from '@/lib/roadmap';
import { publicConfig, saveConfig } from '@/lib/landing';
export const dynamic = 'force-dynamic';

// a IA da ferramenta: chave (nunca volta ao navegador), modelo, raciocínio, prompt e design prompt
export const GET = route(({ user }) => publicConfig(user.id));
export const PUT = route(async ({ user, body }) => saveConfig(user.id, await body()));

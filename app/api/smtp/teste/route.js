import { route } from '@/lib/roadmap';
import { testar } from '@/lib/smtp';
export const dynamic = 'force-dynamic';

// envia um teste para o e-mail da própria pessoa, com os dados do formulário
export const POST = route(async ({ user, body }) => testar(user, await body(), false));

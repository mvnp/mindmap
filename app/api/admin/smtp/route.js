import { route } from '@/lib/roadmap';
import { limparSistema, salvarSistema, verSistema } from '@/lib/smtp';
export const dynamic = 'force-dynamic';

// SMTP do sistema (somente master). DELETE volta ao .env
export const GET = route(() => verSistema(), { master: true });
export const PUT = route(async ({ body }) => salvarSistema(await body()), { master: true });
export const DELETE = route(() => limparSistema(), { master: true });

import { route } from '@/lib/roadmap';
import { continuar } from '@/lib/membros-videos';
export const dynamic = 'force-dynamic';

// assinatura nova para continuar um envio interrompido
export const POST = route(({ user, params }) => continuar(user, params.id), { professor: true });

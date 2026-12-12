import { route } from '@/lib/roadmap';
import { regras } from '@/lib/membros-produtos';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

// cópia do item com tudo o que há dentro, logo depois do original
export const POST = route(({ user, params }) => regras(params.nivel, user).clonar(params.id), { professor: true });

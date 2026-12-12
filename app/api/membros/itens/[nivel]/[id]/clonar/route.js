import { route } from '@/lib/roadmap';
import { cloneItem, getItem } from '@/lib/membros';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

// cópia do item com tudo o que há dentro, logo depois do original
export const POST = route(({ params }) => getItem(params.nivel, cloneItem(params.nivel, params.id)), { master: true });

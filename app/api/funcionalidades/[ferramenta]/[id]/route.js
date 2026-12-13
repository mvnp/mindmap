import { marcar } from '@/lib/funcionalidades';
import { route } from '@/lib/roadmap';
export const dynamic = 'force-dynamic';

// PATCH { checked: boolean }: só o master marca ou desmarca como desenvolvida
export const PATCH = route(async ({ params, body }) => { const { checked } = await body(); marcar(params.ferramenta, params.id, checked === true); }, { master: true });

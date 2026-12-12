import { route } from '@/lib/roadmap';
import { removeSaldo } from '@/lib/saldo';
export const dynamic = 'force-dynamic';

// DELETE: apaga um saldo ou lançamento e devolve o resumo recalculado. Somente master
export const DELETE = route(({ params }) => removeSaldo(params.id), { master: true });

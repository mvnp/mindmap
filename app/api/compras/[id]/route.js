import { route } from '@/lib/roadmap';
import { editCompra } from '@/lib/compras';
export const dynamic = 'force-dynamic';

// { ativo?, validade?, valor?, transacao? }. Compra não se apaga: cancela-se (ativo: false), e o acesso que veio dela sai
export const PATCH = route(async ({ user, params, body }) => editCompra(user, params.id, await body()), { professor: true });

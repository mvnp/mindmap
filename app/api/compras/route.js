import { route } from '@/lib/roadmap';
import { listCompras, registrar } from '@/lib/compras';
export const dynamic = 'force-dynamic';

// ?area= compras de uma Academy (vazio: o master vê todas; o professor, as da primeira dele) · ?aluno= só as de uma pessoa
export const GET = route(({ req, user }) => { const q = new URL(req.url).searchParams; return listCompras(user, { area: q.get('area'), aluno: q.get('aluno') }); }, { professor: true });
// confirma uma compra e libera o acesso: { produto, aluno ou email, comprado_em?, validade?, valor?, checkout?, transacao? }
export const POST = route(async ({ user, body }) => registrar(user, await body()), { professor: true });

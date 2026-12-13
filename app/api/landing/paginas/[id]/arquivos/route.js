import { route } from '@/lib/roadmap';
import { cardForm } from '@/lib/kanban-form';
import { addFiles } from '@/lib/landing';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

// multipart/form-data com "arquivos" (vários)
export const POST = route(async ({ req, user, params }) => addFiles(user.id, params.id, (await cardForm(req)).files));

import { route } from '@/lib/roadmap';
import { restoreVersion } from '@/lib/landing';
export const dynamic = 'force-dynamic';

export const POST = route(({ user, params }) => restoreVersion(user.id, params.id, params.vid));

import { route } from '@/lib/roadmap';
import { overview } from '@/lib/landing';
export const dynamic = 'force-dynamic';

export const GET = route(({ user }) => overview(user.id));

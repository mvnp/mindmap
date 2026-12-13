import { route } from '@/lib/roadmap';
import { areasDe } from '@/lib/membros-areas';
export const dynamic = 'force-dynamic';

// as Academies que a pessoa abre: as que administra e as em que é aluna; o master, todas
export const GET = route(({ user }) => areasDe(user));

import { route } from '@/lib/roadmap';
import { listRoadmapFeatures } from '@/lib/roadmap-features';
export const dynamic = 'force-dynamic';

export const GET = route(async () => listRoadmapFeatures());

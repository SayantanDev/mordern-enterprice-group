import { setUserActive } from '@/controllers/master.controller';
import { withApi } from '@/utils/route';

export const POST = withApi<{ id: string }>(setUserActive, { admin: true });

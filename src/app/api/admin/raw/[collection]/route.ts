import { rawCollection } from '@/controllers/admin.controller';
import { withApi } from '@/utils/route';

export const GET = withApi<{ collection: string }>(rawCollection, { admin: true });

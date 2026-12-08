import { cloneDb } from '@/controllers/admin.controller';
import { withApi } from '@/utils/route';

export const POST = withApi(cloneDb, { admin: true });

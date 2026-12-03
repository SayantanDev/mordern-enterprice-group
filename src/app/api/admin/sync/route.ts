import { sync } from '@/controllers/admin.controller';
import { withApi } from '@/utils/route';

export const POST = withApi(sync, { admin: true });

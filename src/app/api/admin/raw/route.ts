import { rawList } from '@/controllers/admin.controller';
import { withApi } from '@/utils/route';

export const GET = withApi(rawList, { admin: true });

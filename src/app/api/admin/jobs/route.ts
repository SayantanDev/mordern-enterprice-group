import { jobs } from '@/controllers/admin.controller';
import { withApi } from '@/utils/route';

export const GET = withApi(jobs, { admin: true });

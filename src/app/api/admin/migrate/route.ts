import { runMigrate } from '@/controllers/admin.controller';
import { withApi } from '@/utils/route';

export const POST = withApi(runMigrate, { admin: true });

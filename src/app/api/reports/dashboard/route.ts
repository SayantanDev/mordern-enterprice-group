import { dashboard } from '@/controllers/report.controller';
import { withApi } from '@/utils/route';

export const GET = withApi(dashboard, { permit: ['DASHBOARD', 'REPORT'] });

import { referredBy } from '@/controllers/report.controller';
import { withApi } from '@/utils/route';

export const GET = withApi(referredBy, { permit: ['REPORT'] });

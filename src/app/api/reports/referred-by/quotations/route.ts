import { referredByQuotations } from '@/controllers/report.controller';
import { withApi } from '@/utils/route';

export const GET = withApi(referredByQuotations, { permit: ['REPORT'] });

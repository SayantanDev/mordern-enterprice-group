import { profitLoss } from '@/controllers/report.controller';
import { withApi } from '@/utils/route';

export const GET = withApi(profitLoss, { permit: ['REPORT'] });

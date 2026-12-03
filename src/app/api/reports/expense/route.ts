import { expenseReport } from '@/controllers/report.controller';
import { withApi } from '@/utils/route';

export const GET = withApi(expenseReport, { permit: ['REPORT'] });

import { itemwiseInvoices } from '@/controllers/report.controller';
import { withApi } from '@/utils/route';

export const GET = withApi(itemwiseInvoices, { permit: ['REPORT'] });

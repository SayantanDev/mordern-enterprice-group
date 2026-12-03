import { invoices } from '@/controllers/sales.controller';
import { withApi } from '@/utils/route';

export const GET = withApi<{ id: string }>(invoices.payments, { permit: ['SALES'] });

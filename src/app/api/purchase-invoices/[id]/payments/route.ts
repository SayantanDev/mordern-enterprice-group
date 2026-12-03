import { invoices } from '@/controllers/purchase.controller';
import { withApi } from '@/utils/route';

export const GET = withApi<{ id: string }>(invoices.payments, { permit: ['PURCHASE'] });

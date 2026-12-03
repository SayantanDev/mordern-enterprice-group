import { invoices } from '@/controllers/sales.controller';
import { withApi } from '@/utils/route';

export const POST = withApi<{ id: string }>(invoices.cancel, { permit: ['SALES'] });

import { invoices } from '@/controllers/sales.controller';
import { withApi } from '@/utils/route';

export const POST = withApi<{ id: string }>(invoices.setPrinted, { permit: ['SALES'] });

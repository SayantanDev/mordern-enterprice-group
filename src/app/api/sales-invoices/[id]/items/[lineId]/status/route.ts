import { invoices } from '@/controllers/sales.controller';
import { withApi } from '@/utils/route';

export const PATCH = withApi<{ id: string; lineId: string }>(invoices.updateLineStatus, { permit: ['SALES'] });

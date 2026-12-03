import { supplierLedger } from '@/controllers/master.controller';
import { withApi } from '@/utils/route';

export const GET = withApi<{ id: string }>(supplierLedger, { permit: ['SUPPLIER', 'PURCHASE'] });

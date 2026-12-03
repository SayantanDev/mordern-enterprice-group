import { recalcSupplier } from '@/controllers/master.controller';
import { withApi } from '@/utils/route';

export const POST = withApi<{ id: string }>(recalcSupplier, { permit: ['SUPPLIER', 'PURCHASE'] });

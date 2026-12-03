import { payments } from '@/controllers/purchase.controller';
import { crudRestoreHandler } from '@/utils/crud';

export const { POST } = crudRestoreHandler(payments, { permit: ['PURCHASE PAYMENT', 'PURCHASE'] });

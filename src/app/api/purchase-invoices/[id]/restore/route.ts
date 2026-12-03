import { invoices } from '@/controllers/purchase.controller';
import { crudRestoreHandler } from '@/utils/crud';

export const { POST } = crudRestoreHandler(invoices, { permit: ['PURCHASE'] });

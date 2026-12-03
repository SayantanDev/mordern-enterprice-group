import { invoices } from '@/controllers/sales.controller';
import { crudRestoreHandler } from '@/utils/crud';

export const { POST } = crudRestoreHandler(invoices, { permit: ['SALES'] });

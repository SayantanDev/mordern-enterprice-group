import { quotations } from '@/controllers/sales.controller';
import { crudRestoreHandler } from '@/utils/crud';

export const { POST } = crudRestoreHandler(quotations, { permit: ['QUOTATION'] });

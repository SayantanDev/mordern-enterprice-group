import { payments } from '@/controllers/sales.controller';
import { crudRestoreHandler } from '@/utils/crud';

export const { POST } = crudRestoreHandler(payments, { permit: ['SALES'] });

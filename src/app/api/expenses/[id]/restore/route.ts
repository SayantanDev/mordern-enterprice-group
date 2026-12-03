import { expenses } from '@/controllers/master.controller';
import { crudRestoreHandler } from '@/utils/crud';

export const { POST } = crudRestoreHandler(expenses, { permit: ['EXPENSE'] });

import { expenseCategories } from '@/controllers/master.controller';
import { crudRestoreHandler } from '@/utils/crud';

export const { POST } = crudRestoreHandler(expenseCategories, { permit: ['EXPENSE'] });

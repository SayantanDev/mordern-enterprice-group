import { expenses } from '@/controllers/master.controller';
import { crudCollectionHandlers } from '@/utils/crud';

export const { GET, POST } = crudCollectionHandlers(expenses, { permit: ['EXPENSE'] });

import { items } from '@/controllers/master.controller';
import { crudRestoreHandler } from '@/utils/crud';

export const { POST } = crudRestoreHandler(items, { permit: ['ITEM'] });

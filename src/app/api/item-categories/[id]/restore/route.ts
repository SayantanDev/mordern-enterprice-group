import { itemCategories } from '@/controllers/master.controller';
import { crudRestoreHandler } from '@/utils/crud';

export const { POST } = crudRestoreHandler(itemCategories, { permit: ['ITEM'] });

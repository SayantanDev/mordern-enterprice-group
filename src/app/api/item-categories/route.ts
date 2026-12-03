import { itemCategories } from '@/controllers/master.controller';
import { crudCollectionHandlers } from '@/utils/crud';

export const { GET, POST } = crudCollectionHandlers(itemCategories, { permit: ['ITEM'] });

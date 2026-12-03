import { itemBrands } from '@/controllers/master.controller';
import { crudCollectionHandlers } from '@/utils/crud';

export const { GET, POST } = crudCollectionHandlers(itemBrands, { permit: ['ITEM'] });

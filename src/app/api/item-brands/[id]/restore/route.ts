import { itemBrands } from '@/controllers/master.controller';
import { crudRestoreHandler } from '@/utils/crud';

export const { POST } = crudRestoreHandler(itemBrands, { permit: ['ITEM'] });

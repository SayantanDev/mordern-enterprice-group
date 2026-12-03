import { suppliers } from '@/controllers/master.controller';
import { crudCollectionHandlers } from '@/utils/crud';

export const { GET, POST } = crudCollectionHandlers(suppliers, { permit: ['SUPPLIER', 'PURCHASE'] });

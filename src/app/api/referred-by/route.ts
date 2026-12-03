import { referredBy } from '@/controllers/master.controller';
import { crudCollectionHandlers } from '@/utils/crud';

export const { GET, POST } = crudCollectionHandlers(referredBy, { permit: ['REFERRED BY', 'QUOTATION'] });

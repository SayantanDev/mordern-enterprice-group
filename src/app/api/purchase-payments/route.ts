import { payments } from '@/controllers/purchase.controller';
import { crudCollectionHandlers } from '@/utils/crud';

export const { GET, POST } = crudCollectionHandlers(payments, { permit: ['PURCHASE PAYMENT', 'PURCHASE'] });

import { invoices } from '@/controllers/purchase.controller';
import { crudCollectionHandlers } from '@/utils/crud';

export const { GET, POST } = crudCollectionHandlers(invoices, { permit: ['PURCHASE'] });

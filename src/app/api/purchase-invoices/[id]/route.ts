import { invoices } from '@/controllers/purchase.controller';
import { crudItemHandlers } from '@/utils/crud';

export const { GET, PUT, PATCH, DELETE } = crudItemHandlers(invoices, { permit: ['PURCHASE'] });

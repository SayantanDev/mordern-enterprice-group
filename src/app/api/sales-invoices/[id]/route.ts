import { invoices } from '@/controllers/sales.controller';
import { crudItemHandlers } from '@/utils/crud';

export const { GET, PUT, PATCH, DELETE } = crudItemHandlers(invoices, { permit: ['SALES'] });

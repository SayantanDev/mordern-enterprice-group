import { quotations } from '@/controllers/sales.controller';
import { crudItemHandlers } from '@/utils/crud';

export const { GET, PUT, PATCH, DELETE } = crudItemHandlers(quotations, { permit: ['QUOTATION'] });

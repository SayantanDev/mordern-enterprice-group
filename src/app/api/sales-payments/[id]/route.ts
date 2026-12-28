import { payments } from '@/controllers/sales.controller';
import { crudItemHandlers } from '@/utils/crud';

export const { GET, PUT, PATCH, DELETE } = crudItemHandlers(payments, { permit: ['PAYMENT IN', 'MONEY RECEIPT', 'SALES'] });

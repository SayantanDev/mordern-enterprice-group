import { payments } from '@/controllers/sales.controller';
import { crudCollectionHandlers } from '@/utils/crud';

export const { GET, POST } = crudCollectionHandlers(payments, { permit: ['PAYMENT IN', 'MONEY RECEIPT', 'SALES'] });

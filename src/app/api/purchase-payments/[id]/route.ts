import { payments } from '@/controllers/purchase.controller';
import { crudItemHandlers } from '@/utils/crud';

export const { GET, PUT, PATCH, DELETE } = crudItemHandlers(payments, { permit: ['PURCHASE PAYMENT', 'PURCHASE'] });

import customers from '@/controllers/customer.controller';
import { crudCollectionHandlers } from '@/utils/crud';

export const { GET, POST } = crudCollectionHandlers(customers, { permit: ['CUSTOMER', 'SALES'] });

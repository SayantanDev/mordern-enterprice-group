import customers from '@/controllers/customer.controller';
import { crudItemHandlers } from '@/utils/crud';

export const { GET, PUT, PATCH, DELETE } = crudItemHandlers(customers, { permit: ['CUSTOMER', 'SALES'] });

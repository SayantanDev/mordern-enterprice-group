import customers from '@/controllers/customer.controller';
import { crudRestoreHandler } from '@/utils/crud';

export const { POST } = crudRestoreHandler(customers, { permit: ['CUSTOMER', 'SALES'] });

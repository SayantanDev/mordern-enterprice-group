import customers from '@/controllers/customer.controller';
import { withApi } from '@/utils/route';

export const GET = withApi<{ id: string }>(customers.invoices, { permit: ['CUSTOMER', 'SALES'] });

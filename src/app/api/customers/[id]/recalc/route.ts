import customers from '@/controllers/customer.controller';
import { withApi } from '@/utils/route';

export const POST = withApi<{ id: string }>(customers.recalc, { permit: ['CUSTOMER', 'SALES'] });

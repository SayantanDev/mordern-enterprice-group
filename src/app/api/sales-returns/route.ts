import { returns } from '@/controllers/sales.controller';
import { withApi } from '@/utils/route';

export const GET = withApi(returns.list, { permit: ['SALES RETURN'] });
export const POST = withApi(returns.create, { permit: ['SALES RETURN'] });

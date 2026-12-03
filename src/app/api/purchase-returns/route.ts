import { returns } from '@/controllers/purchase.controller';
import { withApi } from '@/utils/route';

export const GET = withApi(returns.list, { permit: ['PURCHASE RETURN'] });
export const POST = withApi(returns.create, { permit: ['PURCHASE RETURN'] });

import { returns } from '@/controllers/purchase.controller';
import { withApi } from '@/utils/route';

export const GET = withApi<{ id: string }>(returns.get, { permit: ['PURCHASE RETURN'] });
export const DELETE = withApi<{ id: string }>(returns.remove, { permit: ['PURCHASE RETURN'] });

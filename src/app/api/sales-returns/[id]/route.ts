import { returns } from '@/controllers/sales.controller';
import { withApi } from '@/utils/route';

export const GET = withApi<{ id: string }>(returns.get, { permit: ['SALES RETURN'] });
export const DELETE = withApi<{ id: string }>(returns.remove, { permit: ['SALES RETURN'] });

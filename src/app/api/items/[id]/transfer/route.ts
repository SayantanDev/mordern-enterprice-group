import { transferItemStock } from '@/controllers/master.controller';
import { withApi } from '@/utils/route';

export const POST = withApi<{ id: string }>(transferItemStock, { permit: ['ITEM'] });
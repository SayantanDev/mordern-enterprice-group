import { quotations } from '@/controllers/sales.controller';
import { withApi } from '@/utils/route';

export const POST = withApi<{ id: string }>(quotations.convert, { permits: [['QUOTATION'], ['SALES']] });

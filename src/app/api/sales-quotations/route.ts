import { quotations } from '@/controllers/sales.controller';
import { crudCollectionHandlers } from '@/utils/crud';

export const { GET, POST } = crudCollectionHandlers(quotations, { permit: ['QUOTATION'] });

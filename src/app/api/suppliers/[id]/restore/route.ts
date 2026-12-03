import { suppliers } from '@/controllers/master.controller';
import { crudRestoreHandler } from '@/utils/crud';

export const { POST } = crudRestoreHandler(suppliers, { permit: ['SUPPLIER', 'PURCHASE'] });

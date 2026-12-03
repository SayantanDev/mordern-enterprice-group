import { referredBy } from '@/controllers/master.controller';
import { crudRestoreHandler } from '@/utils/crud';

export const { POST } = crudRestoreHandler(referredBy, { permit: ['REFERRED BY', 'QUOTATION'] });

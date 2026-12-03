import { uoms } from '@/controllers/master.controller';
import { crudRestoreHandler } from '@/utils/crud';

export const { POST } = crudRestoreHandler(uoms, { permit: ['ITEM'] });

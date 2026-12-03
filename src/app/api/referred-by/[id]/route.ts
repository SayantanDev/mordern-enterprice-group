import { referredBy } from '@/controllers/master.controller';
import { crudItemHandlers } from '@/utils/crud';

export const { GET, PUT, PATCH, DELETE } = crudItemHandlers(referredBy, { permit: ['REFERRED BY', 'QUOTATION'] });

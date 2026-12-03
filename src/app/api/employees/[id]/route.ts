import { employees } from '@/controllers/master.controller';
import { crudItemHandlers } from '@/utils/crud';

export const { GET, PUT, PATCH, DELETE } = crudItemHandlers(employees, { admin: true });

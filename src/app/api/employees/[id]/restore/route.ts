import { employees } from '@/controllers/master.controller';
import { crudRestoreHandler } from '@/utils/crud';

export const { POST } = crudRestoreHandler(employees, { admin: true });

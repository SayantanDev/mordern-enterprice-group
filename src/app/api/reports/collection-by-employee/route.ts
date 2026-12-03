import { collectionByEmployee } from '@/controllers/report.controller';
import { withApi } from '@/utils/route';

export const GET = withApi(collectionByEmployee, { permit: ['REPORT'] });

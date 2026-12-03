import { getCompany, updateCompany } from '@/controllers/master.controller';
import { withApi } from '@/utils/route';

export const GET = withApi(getCompany);
export const PUT = withApi(updateCompany, { admin: true });

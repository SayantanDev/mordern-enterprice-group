import { login } from '@/controllers/auth.controller';
import { withApi } from '@/utils/route';

export const POST = withApi(login, { auth: false });

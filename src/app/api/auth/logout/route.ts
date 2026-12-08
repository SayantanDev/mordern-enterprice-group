import { logout } from '@/controllers/auth.controller';
import { withApi } from '@/utils/route';

export const POST = withApi(logout, { auth: false });

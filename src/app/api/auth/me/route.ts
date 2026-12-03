import { me } from '@/controllers/auth.controller';
import { withApi } from '@/utils/route';

export const GET = withApi(me);

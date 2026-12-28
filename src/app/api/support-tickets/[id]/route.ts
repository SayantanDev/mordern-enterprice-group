import { getTicket } from '@/controllers/support.controller';
import { withApi } from '@/utils/route';

export const GET = withApi<{ id: string }>(getTicket);

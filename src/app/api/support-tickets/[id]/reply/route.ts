import { replyTicket } from '@/controllers/support.controller';
import { withApi } from '@/utils/route';

export const POST = withApi<{ id: string }>(replyTicket, { status: 201 });

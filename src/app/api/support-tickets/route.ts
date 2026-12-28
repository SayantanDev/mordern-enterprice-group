import { createTicket, listTickets } from '@/controllers/support.controller';
import { withApi } from '@/utils/route';

export const GET = withApi(listTickets);
export const POST = withApi(createTicket, { status: 201 });

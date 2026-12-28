import { SupportTicket, type ISupportTicket } from '@/models';
import { TICKET_PRIORITIES, type TicketPriority } from '@/models/SupportTicket';
import {
  getDeskTicket,
  raiseDeskTicket,
  replyDeskTicket,
  type DeskTicket,
} from '@/services/supportDesk';
import { bad, notFound } from '@/utils/http';
import type { ApiContext } from '@/utils/route';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function text(body: Record<string, unknown>, field: string, label: string, max: number): string {
  const value = typeof body[field] === 'string' ? body[field].trim() : '';
  if (!value) throw bad(`${label} is required`);
  if (value.length > max) throw bad(`${label} must be at most ${max} characters`);
  return value;
}

// Everyone sees the tickets they raised; an ADMIN sees all of them.
function visibleTo(ctx: ApiContext): Record<string, unknown> {
  const own = ctx.user!.role === 'ADMIN' ? {} : { addedBy: ctx.user!._id };
  return { ...own, isDeleted: { $ne: true } };
}

const countReplies = (desk: DeskTicket) =>
  desk.messages.filter((m) => m.sender === 'support').length;

const deskState = (desk: DeskTicket) => ({
  status: desk.status,
  closedAt: desk.closedAt ? new Date(desk.closedAt) : null,
  lastMessageAt: new Date(desk.lastMessageAt),
  supportReplies: countReplies(desk),
});

function toRow(t: ISupportTicket) {
  return {
    _id: t._id,
    ticketNumber: t.ticketNumber,
    subject: t.subject,
    priority: t.priority,
    status: t.status,
    closedAt: t.closedAt ?? null,
    createdAt: t.createdAt,
    lastMessageAt: t.lastMessageAt,
    addedBy: t.addedBy,
    addedByName: t.addedByName,
    newReplies: Math.max(0, t.supportReplies - t.seenReplies),
  };
}

// Saves the latest state. Only the person who raised the ticket marks replies as seen.
async function saveDeskState(ctx: ApiContext, ticket: ISupportTicket, desk: DeskTicket, opened: boolean) {
  const seen = opened && ticket.addedBy === ctx.user!._id;
  return SupportTicket.findByIdAndUpdate(
    ticket._id,
    { $set: { ...deskState(desk), ...(seen ? { seenReplies: countReplies(desk) } : {}) } },
    { new: true }
  ).lean<ISupportTicket>();
}

async function loadWithToken(ctx: ApiContext): Promise<ISupportTicket> {
  const id = Number(ctx.params.id);
  if (!Number.isInteger(id)) throw bad('Invalid ticket id');
  const ticket = await SupportTicket.findOne({ ...visibleTo(ctx), _id: id })
    .select('+ticketToken')
    .lean<ISupportTicket>();
  if (!ticket) throw notFound('Ticket');
  return ticket;
}

// ?sync=1 also fetches the latest state of the listed tickets from the support
// desk. The page shows the saved list first, so a slow desk never blocks it.
export async function listTickets(ctx: ApiContext) {
  const limit = 10;
  const page = Math.max(Number.parseInt(ctx.query.page, 10) || 1, 1);
  const filter = visibleTo(ctx);

  const [found, total] = await Promise.all([
    SupportTicket.find(filter)
      .select('+ticketToken')
      .sort({ lastMessageAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean<ISupportTicket[]>(),
    SupportTicket.countDocuments(filter),
  ]);

  let rows = found;
  let syncError: string | null = null;
  if (ctx.query.sync === '1') {
    rows = await Promise.all(
      found.map(async (ticket) => {
        try {
          const desk = await getDeskTicket(ticket.ticketNumber, ticket.ticketToken);
          return (await saveDeskState(ctx, ticket, desk, false)) ?? ticket;
        } catch (err) {
          syncError = err instanceof Error ? err.message : 'Could not refresh tickets';
          return ticket;
        }
      })
    );
  }

  return { data: rows.map(toRow), total, page, pages: Math.max(1, Math.ceil(total / limit)), syncError };
}

export async function createTicket(ctx: ApiContext) {
  const user = ctx.user!;
  const email = text(ctx.body, 'email', 'Email', 200);
  const subject = text(ctx.body, 'subject', 'Subject', 200);
  const message = text(ctx.body, 'message', 'Message', 5000);
  const priority = (ctx.body.priority || 'medium') as TicketPriority;
  if (!EMAIL_PATTERN.test(email)) throw bad('Email is not valid');
  if (!TICKET_PRIORITIES.includes(priority)) throw bad('Priority is not valid');

  const { ticketToken, ...desk } = await raiseDeskTicket({
    name: user.fullName.slice(0, 100),
    email,
    phone: user.contactNo?.slice(0, 30),
    subject,
    message,
    priority,
  });

  const ticket = await new SupportTicket({
    ...deskState(desk),
    addedBy: user._id,
    addedByName: user.fullName,
    email,
    ticketNumber: desk.ticketNumber,
    ticketToken,
    subject,
    priority,
  }).save();

  return toRow(ticket);
}

export async function getTicket(ctx: ApiContext) {
  const ticket = await loadWithToken(ctx);
  const desk = await getDeskTicket(ticket.ticketNumber, ticket.ticketToken);
  const saved = await saveDeskState(ctx, ticket, desk, true);
  return { ...toRow(saved ?? ticket), messages: desk.messages };
}

export async function replyTicket(ctx: ApiContext) {
  const message = text(ctx.body, 'message', 'Message', 5000);
  const ticket = await loadWithToken(ctx);
  const desk = await replyDeskTicket(ticket.ticketNumber, ticket.ticketToken, message);
  const saved = await saveDeskState(ctx, ticket, desk, true);
  return { ...toRow(saved ?? ticket), messages: desk.messages };
}

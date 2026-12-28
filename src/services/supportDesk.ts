import type { TicketPriority, TicketStatus } from '@/models/SupportTicket';
import { HttpError } from '@/utils/http';

// Server-only client for the support desk ticket API.

export interface DeskMessage {
  id: string;
  sender: 'customer' | 'support';
  message: string;
  createdAt: string;
}

export interface DeskTicket {
  ticketNumber: string;
  subject: string;
  priority: TicketPriority;
  status: TicketStatus;
  isClosed: boolean;
  closedAt: string | null;
  createdAt: string;
  lastMessageAt: string;
  messages: DeskMessage[];
}

export interface NewDeskTicket {
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
  priority: TicketPriority;
}

// Problems the user can act on. Anything else is a setup or network problem.
const PASS_THROUGH = new Set([400, 409, 429]);

async function request<T>(
  path: string,
  { token, body, timeoutMs = 40000 }: { token?: string; body?: unknown; timeoutMs?: number } = {}
): Promise<T> {
  const url = process.env.TICKET_API_URL;
  const key = process.env.TICKET_API_KEY;
  if (!url || !key) {
    throw new HttpError(503, 'Support tickets are not set up. TICKET_API_URL or TICKET_API_KEY is missing.');
  }

  let res: Response;
  let json: { data?: T; message?: string } | null;
  try {
    res = await fetch(url + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': key,
        ...(token ? { 'X-Ticket-Token': token } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
    });
    json = await res.json();
  } catch {
    throw new HttpError(502, 'The support desk did not respond. Please try again in a minute.');
  }

  if (res.ok && json?.data) return json.data;
  if (PASS_THROUGH.has(res.status)) {
    throw new HttpError(res.status, json?.message || 'The support desk refused the request');
  }
  if (res.status === 401) {
    throw new HttpError(502, 'The support desk rejected the API key. Please tell your administrator.');
  }
  if (res.status === 404) throw new HttpError(404, 'The support desk could not find this ticket');
  throw new HttpError(502, 'The support desk has a problem. Please try again later.');
}

export const raiseDeskTicket = (details: NewDeskTicket) =>
  request<DeskTicket & { ticketToken: string }>('', { body: details });

export const getDeskTicket = (number: string, token: string, timeoutMs?: number) =>
  request<DeskTicket>(`/${encodeURIComponent(number)}`, { token, timeoutMs });

export const replyDeskTicket = (number: string, token: string, message: string) =>
  request<DeskTicket>(`/${encodeURIComponent(number)}/reply`, { token, body: { message } });

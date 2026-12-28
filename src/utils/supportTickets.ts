import { createIdempotencyKey, getClientAuthHeaders } from './clientAuth';

export interface SupportTicketRow {
  _id: number;
  ticketNumber: string;
  subject: string;
  priority: 'low' | 'medium' | 'high';
  status: 'open' | 'in_progress' | 'closed';
  closedAt: string | null;
  createdAt: string;
  lastMessageAt: string;
  addedBy: number;
  addedByName: string;
  newReplies: number;
}

export interface SupportTicketDetail extends SupportTicketRow {
  messages: { id: string; sender: 'customer' | 'support'; message: string; createdAt: string }[];
}

export const TICKET_STATUS = {
  open: { label: 'Open', className: 'border-amber-300 bg-amber-50 text-amber-800' },
  in_progress: { label: 'In progress', className: 'border-sky-300 bg-sky-50 text-sky-800' },
  closed: { label: 'Finished', className: 'border-emerald-300 bg-emerald-50 text-emerald-800' },
} as const;

export const formatTicketTime = (value: string) =>
  new Date(value).toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit',
  });

export async function supportRequest<T>(path = '', body?: unknown): Promise<T> {
  const res = await fetch(`/api/support-tickets${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      ...getClientAuthHeaders(),
      ...(body
        ? { 'Content-Type': 'application/json', 'x-idempotency-key': createIdempotencyKey() }
        : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || json.message || 'Something went wrong');
  return json as T;
}

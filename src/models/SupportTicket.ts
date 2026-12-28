import mongoose, { Model, Schema } from 'mongoose';
import { base, BaseFields } from './plugins';

export const TICKET_PRIORITIES = ['low', 'medium', 'high'] as const;
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];
export type TicketStatus = 'open' | 'in_progress' | 'closed';

// Local record of a ticket raised with the support desk. The conversation
// itself lives in the support desk and is read through its API.
export interface ISupportTicket extends BaseFields {
  addedBy: number;
  addedByName: string;
  email: string;
  ticketNumber: string;
  ticketToken: string;
  subject: string;
  priority: TicketPriority;
  status: TicketStatus;
  closedAt?: Date | null;
  lastMessageAt: Date;
  supportReplies: number;
  seenReplies: number;
}

const supportTicketSchema = new Schema<ISupportTicket>({
  addedByName: { type: String, required: true },
  email: { type: String, required: true },
  ticketNumber: { type: String, required: true, unique: true },
  // Needed to read the ticket from the support desk. Never sent to the browser.
  ticketToken: { type: String, required: true, select: false },
  subject: { type: String, required: true },
  priority: { type: String, enum: [...TICKET_PRIORITIES], default: 'medium' },
  status: { type: String, enum: ['open', 'in_progress', 'closed'], default: 'open' },
  closedAt: { type: Date, default: null },
  lastMessageAt: { type: Date, required: true },
  supportReplies: { type: Number, default: 0 },
  seenReplies: { type: Number, default: 0 },
});
base(supportTicketSchema);
supportTicketSchema.index({ addedBy: 1, lastMessageAt: -1 });

export const SupportTicket: Model<ISupportTicket> =
  (mongoose.models.SupportTicket as Model<ISupportTicket>) ||
  mongoose.model<ISupportTicket>('SupportTicket', supportTicketSchema, 'support_tickets');

export default SupportTicket;

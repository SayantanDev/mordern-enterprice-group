"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import SupportModal from "./SupportModal";
import {
  formatTicketTime,
  supportRequest,
  TICKET_STATUS,
  type SupportTicketDetail,
  type SupportTicketRow,
} from "@/utils/supportTickets";

const POLL_MS = 15000;

interface TicketDetailModalProps {
  ticket: SupportTicketRow;
  onClose: () => void;
}

export default function TicketDetailModal({ ticket, onClose }: TicketDetailModalProps) {
  const [detail, setDetail] = useState<SupportTicketDetail | null>(null);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      setDetail(await supportRequest<SupportTicketDetail>(`/${ticket._id}`));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the ticket");
    }
  }, [ticket._id]);

  useEffect(() => {
    const first = window.setTimeout(load, 0);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, POLL_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [load]);

  const messageCount = detail?.messages.length;
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messageCount]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    setError(null);
    try {
      setDetail(await supportRequest<SupportTicketDetail>(`/${ticket._id}/reply`, { message: reply }));
      setReply("");
    } catch (err) {
      const failure = err instanceof Error ? err.message : "Could not send the reply";
      // The ticket may have just been closed, so show its current state too
      await load();
      setError(failure);
    } finally {
      setSending(false);
    }
  }

  const status = detail?.status ?? ticket.status;

  return (
    <SupportModal
      title={ticket.subject}
      subtitle={`${ticket.ticketNumber} · ${TICKET_STATUS[status].label}`}
      onClose={onClose}
    >
      <div className="min-h-40 flex-1 space-y-3 overflow-y-auto bg-slate-50 px-6 py-4" aria-live="polite">
        {!detail && !error && <p className="text-sm text-slate-500">Loading messages...</p>}
        {detail?.messages.map((m) => {
          const fromSupport = m.sender === "support";
          return (
            <div key={m.id} className={`flex ${fromSupport ? "justify-start" : "justify-end"}`}>
              <div
                className={`max-w-[85%] rounded-lg border px-3 py-2 ${
                  fromSupport ? "border-slate-200 bg-white" : "border-amber-200 bg-amber-50"
                }`}
              >
                <p className="text-[13px] break-words whitespace-pre-wrap text-slate-800">{m.message}</p>
                <p className="mt-1 text-[11px] text-slate-500">
                  {fromSupport ? "Support team" : ticket.addedByName} · {formatTicketTime(m.createdAt)}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      <div className="shrink-0 border-t border-slate-200 px-6 py-4">
        {error && (
          <div role="alert" className="mb-3 border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {error}
          </div>
        )}
        {status === "closed" ? (
          <p className="text-[12.5px] font-semibold text-emerald-800">
            This ticket is finished. If you still need help, raise a new ticket.
          </p>
        ) : (
          <form onSubmit={send} className="flex items-end gap-2">
            <textarea
              aria-label="Your reply" placeholder="Write a reply" data-no-uppercase="true"
              rows={2} maxLength={5000} value={reply} onChange={(e) => setReply(e.target.value)}
              className="input-premium h-auto flex-1 py-2"
            />
            <button type="submit" disabled={!detail || sending || !reply.trim()} className="btn-add">
              {sending ? "Sending..." : "Send"}
            </button>
          </form>
        )}
      </div>
    </SupportModal>
  );
}

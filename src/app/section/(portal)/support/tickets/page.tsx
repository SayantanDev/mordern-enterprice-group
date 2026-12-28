"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/AuthContext";
import RaiseTicketModal from "@/components/RaiseTicketModal";
import TicketDetailModal from "@/components/TicketDetailModal";
import { isAdminUser } from "@/utils/permissions";
import {
  formatTicketTime,
  supportRequest,
  TICKET_STATUS,
  type SupportTicketRow,
} from "@/utils/supportTickets";

const POLL_MS = 30000;

interface TicketList {
  data: SupportTicketRow[];
  pages: number;
  syncError: string | null;
}

export default function SupportTicketsPage() {
  const { user } = useAuth();
  const showRaisedBy = isAdminUser(user);
  const [page, setPage] = useState(1);
  const [list, setList] = useState<TicketList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [raising, setRaising] = useState(false);
  const [selected, setSelected] = useState<SupportTicketRow | null>(null);
  const latestRequest = useRef(0);

  const load = useCallback(
    async (sync: boolean) => {
      const request = ++latestRequest.current;
      try {
        const next = await supportRequest<TicketList>(`?page=${page}${sync ? "&sync=1" : ""}`);
        if (request !== latestRequest.current) return;
        setList(next);
        setError(next.syncError);
      } catch (err) {
        if (request === latestRequest.current) {
          setError(err instanceof Error ? err.message : "Could not load tickets");
        }
      }
    },
    [page],
  );

  // Saved list first, then the latest state from the support desk
  const refresh = useCallback(async () => {
    await load(false);
    await load(true);
  }, [load]);

  useEffect(() => {
    const first = window.setTimeout(refresh, 0);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load(true);
    }, POLL_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [load, refresh]);

  const closeRaise = useCallback(() => setRaising(false), []);
  const closeDetail = useCallback(() => {
    setSelected(null);
    void load(false);
  }, [load]);

  const columns = showRaisedBy ? 5 : 4;
  const th = "border-r border-slate-200 px-4 py-3 last:border-r-0";
  const td = "border-r border-slate-200 px-4 py-3 last:border-r-0";

  return (
    <div className="bg-white px-5 py-6 sm:px-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[22px] font-bold tracking-tight text-slate-900">Support Tickets</h1>
        <button type="button" onClick={() => setRaising(true)} className="btn-add">
          <span className="text-base leading-none">+</span>
          <span>Raise ticket</span>
        </button>
      </div>

      {error && (
        <div role="alert" className="mb-4 rounded border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      <div className="overflow-x-auto border border-slate-200">
        <table className="w-full min-w-[640px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 text-[10.5px] font-bold uppercase tracking-wide text-slate-700">
              <th className={th}>Ticket</th>
              {showRaisedBy && <th className={th}>Raised by</th>}
              <th className={th}>Priority</th>
              <th className={th}>Status</th>
              <th className={th}>Last message</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-[12px] text-slate-800">
            {!list || list.data.length === 0 ? (
              <tr>
                <td colSpan={columns} className="py-10 text-center text-sm text-slate-500">
                  {list ? "No tickets yet. Raise one when you need help." : error ? "" : "Loading tickets..."}
                </td>
              </tr>
            ) : (
              list.data.map((ticket) => (
                <tr key={ticket._id} className="hover:bg-slate-50/70">
                  <td className={td}>
                    <button
                      type="button"
                      onClick={() => setSelected(ticket)}
                      className="cursor-pointer text-left font-bold break-words text-amber-800 hover:underline"
                    >
                      {ticket.subject}
                    </button>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      {ticket.ticketNumber}
                      {ticket.newReplies > 0 && (
                        <span className="ml-2 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white">
                          {ticket.newReplies} new {ticket.newReplies === 1 ? "reply" : "replies"}
                        </span>
                      )}
                    </div>
                  </td>
                  {showRaisedBy && <td className={td}>{ticket.addedByName}</td>}
                  <td className={`${td} capitalize`}>{ticket.priority}</td>
                  <td className={td}>
                    <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap ${TICKET_STATUS[ticket.status].className}`}>
                      {TICKET_STATUS[ticket.status].label}
                    </span>
                  </td>
                  <td className={`${td} tabular-nums`}>{formatTicketTime(ticket.lastMessageAt)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {list && list.pages > 1 && (
        <div className="mt-4 flex items-center justify-end gap-2 text-xs text-slate-600">
          <button type="button" className="page-btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Previous
          </button>
          <span>Page {page} of {list.pages}</span>
          <button type="button" className="page-btn" disabled={page >= list.pages} onClick={() => setPage(page + 1)}>
            Next
          </button>
        </div>
      )}

      {raising && (
        <RaiseTicketModal
          onClose={closeRaise}
          onRaised={(ticket) => {
            setRaising(false);
            setSelected(ticket);
          }}
        />
      )}
      {selected && <TicketDetailModal key={selected._id} ticket={selected} onClose={closeDetail} />}
    </div>
  );
}

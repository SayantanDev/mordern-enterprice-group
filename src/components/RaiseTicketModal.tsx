"use client";

import React, { useState } from "react";
import SupportModal from "./SupportModal";
import { supportRequest, type SupportTicketRow } from "@/utils/supportTickets";

const EMAIL_KEY = "meg_support_email";
const labelClass = "mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-slate-600";

function rememberedEmail(): string {
  try {
    return localStorage.getItem(EMAIL_KEY) || "";
  } catch {
    return "";
  }
}

interface RaiseTicketModalProps {
  onClose: () => void;
  onRaised: (ticket: SupportTicketRow) => void;
}

export default function RaiseTicketModal({ onClose, onRaised }: RaiseTicketModalProps) {
  const [email, setEmail] = useState(rememberedEmail);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [priority, setPriority] = useState("medium");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const ticket = await supportRequest<SupportTicketRow>("", { email, subject, message, priority });
      try {
        localStorage.setItem(EMAIL_KEY, email);
      } catch {
        // remembering the email is optional
      }
      onRaised(ticket);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not raise the ticket");
      setSaving(false);
    }
  }

  return (
    <SupportModal title="Raise a ticket" subtitle="Our support team will reply here." onClose={onClose}>
      <form onSubmit={submit} className="space-y-4 overflow-y-auto px-6 py-5">
        {error && (
          <div role="alert" className="border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {error}
          </div>
        )}
        <div>
          <label htmlFor="ticket-subject" className={labelClass}>Subject *</label>
          <input
            id="ticket-subject" type="text" data-no-uppercase="true" required maxLength={200} autoFocus
            value={subject} onChange={(e) => setSubject(e.target.value)} className="input-premium w-full"
          />
        </div>
        <div>
          <label htmlFor="ticket-message" className={labelClass}>What is the problem? *</label>
          <textarea
            id="ticket-message" data-no-uppercase="true" required maxLength={5000} rows={5}
            value={message} onChange={(e) => setMessage(e.target.value)}
            className="input-premium h-auto w-full py-2"
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="ticket-email" className={labelClass}>Your email *</label>
            <input
              id="ticket-email" type="email" required maxLength={200} value={email}
              onChange={(e) => setEmail(e.target.value)} className="input-premium w-full"
            />
          </div>
          <div>
            <label htmlFor="ticket-priority" className={labelClass}>Priority</label>
            <select
              id="ticket-priority" value={priority} onChange={(e) => setPriority(e.target.value)}
              className="input-premium w-full"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="page-btn h-9 px-4">Cancel</button>
          <button type="submit" disabled={saving} className="btn-add">
            {saving ? "Sending..." : "Raise ticket"}
          </button>
        </div>
      </form>
    </SupportModal>
  );
}

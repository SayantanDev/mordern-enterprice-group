"use client";

import React, { useEffect, useRef, useState } from "react";
import { getClientAuthHeaders } from "@/utils/clientAuth";

interface StaffOption {
  _id: number;
  name: string;
}

interface AssignStaffModalProps {
  invoiceId: string | null;
  /** "edit" changes or removes the staff; "assign" is the step before printing. */
  mode?: "assign" | "edit";
  onClose: () => void;
  onAssigned: (invoiceId: string) => void;
  onToast: (msg: string) => void;
}

export default function AssignStaffModal({
  invoiceId,
  mode = "assign",
  onClose,
  onAssigned,
  onToast,
}: AssignStaffModalProps) {
  const [staffList, setStaffList] = useState<StaffOption[]>([]);
  // An invoice holds one staff member.
  const [selectedStaff, setSelectedStaff] = useState<StaffOption | null>(null);
  const [loadedInvoiceId, setLoadedInvoiceId] = useState<string | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const isEdit = mode === "edit";

  useEffect(() => {
    if (!invoiceId) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [invoiceId, onClose]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    if (!invoiceId) return;
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);
      setDropdownOpen(false);
      setSelectedStaff(null);
      setLoadedInvoiceId(null);
      try {
        const headers = getClientAuthHeaders();
        const [staffRes, invRes] = await Promise.all([
          fetch("/api/staff?limit=all", { headers }),
          fetch(`/api/sales-invoices/${invoiceId}`, { headers }),
        ]);

        // Without the current staff, saving an edit could wrongly clear it.
        if (isEdit && (!staffRes.ok || !invRes.ok)) {
          throw new Error("Failed to load staff details. Please try again.");
        }

        const staffJson = staffRes.ok ? await staffRes.json() : { data: [] };
        const invJson = invRes.ok ? await invRes.json() : null;
        if (!active) return;

        const allStaff: StaffOption[] = Array.isArray(staffJson.data)
          ? staffJson.data.map((s: { _id: number; name?: string }) => ({
              _id: Number(s._id),
              name: String(s.name || "STAFF").toUpperCase(),
            }))
          : [];
        setStaffList(allStaff);

        // Pre-select currently assigned staff if any
        const currentStaffId =
          typeof invJson?.staff === "object" && invJson.staff
            ? Number(invJson.staff._id)
            : invJson?.staff
              ? Number(invJson.staff)
              : null;

        // Staff deleted from the master list still belongs to old invoices.
        setSelectedStaff(
          currentStaffId
            ? allStaff.find((s) => s._id === currentStaffId) || {
                _id: currentStaffId,
                name: String(invJson.staff?.name || "STAFF").toUpperCase(),
              }
            : null,
        );
        setLoadedInvoiceId(invoiceId);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load staff list");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [invoiceId, isEdit]);

  if (!invoiceId) return null;

  function toggleStaff(option: StaffOption) {
    setSelectedStaff((prev) => (prev?._id === option._id ? null : option));
    setDropdownOpen(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!invoiceId) return;

    setSubmitting(true);
    setError(null);
    try {
      if (selectedStaff || isEdit) {
        const res = await fetch(`/api/sales-invoices/${invoiceId}`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            ...getClientAuthHeaders(),
          },
          body: JSON.stringify({
            staff: selectedStaff?._id ?? null,
          }),
        });
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          throw new Error(json.error || "Failed to assign staff");
        }
        onToast(selectedStaff ? `Assigned ${selectedStaff.name}` : "Staff removed");
      }
      onAssigned(invoiceId);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to assign staff");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="assign-staff-title"
        className="w-full max-w-[460px] rounded-none bg-white shadow-2xl"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 pt-5 pb-3">
          <h2 id="assign-staff-title" className="text-lg font-bold text-slate-900">
            {isEdit ? "Edit Staff" : "Assign Staff"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="px-6 pb-6">
          {error && (
            <div className="mb-3 rounded border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          {/* Staff Picker */}
          <div ref={pickerRef} className="relative">
            <div
              onClick={() => !loading && setDropdownOpen((prev) => !prev)}
              className="flex min-h-[40px] w-full cursor-pointer flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 focus-within:border-amber-500"
            >
              {loading ? (
                <span className="text-xs text-slate-400">Loading staff...</span>
              ) : !selectedStaff ? (
                <span className="text-xs text-slate-400">Select staff...</span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-400/50 bg-neutral-900 px-2.5 py-1 text-[11px] font-medium text-amber-200">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedStaff(null);
                    }}
                    className="leading-none text-white/90 hover:text-white"
                    aria-label={`Remove ${selectedStaff.name}`}
                  >
                    ×
                  </button>
                  <span>{selectedStaff.name}</span>
                </span>
              )}
            </div>

            {dropdownOpen && (
              <div className="absolute right-0 left-0 z-30 mt-1 max-h-48 overflow-y-auto rounded border border-slate-200 bg-white py-1 shadow-lg">
                {staffList.length === 0 ? (
                  <div className="px-3 py-2 text-xs text-slate-500">
                    No staff members found.
                  </div>
                ) : (
                  staffList.map((option) => {
                    const isSelected = selectedStaff?._id === option._id;
                    return (
                      <button
                        key={option._id}
                        type="button"
                        onClick={() => toggleStaff(option)}
                        className={`block w-full px-3 py-2 text-left text-xs transition-colors ${
                          isSelected
                            ? "bg-amber-50 font-semibold text-amber-950"
                            : "text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        {option.name}
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* Centered Submit Button */}
          <div className="mt-5 flex justify-center">
            <button
              type="submit"
              disabled={
                submitting || loading || (isEdit && loadedInvoiceId !== invoiceId)
              }
              className="btn-add px-6"
            >
              {submitting ? "Submitting..." : "Submit"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

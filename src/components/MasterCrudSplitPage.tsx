"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { getClientAuthHeaders } from "@/utils/clientAuth";
import {
  FieldError,
  SuccessAlert,
  ValidationAlert,
  ValidationIssue,
  fieldControlClass,
  focusValidationField,
} from "@/components/FormValidation";

export interface MasterFieldDef {
  key: string;
  label: string;
  required?: boolean;
  type: "text" | "textarea" | "boolean";
  placeholder?: string;
  defaultValue?: string | boolean;
}

export interface MasterColumnDef {
  key: string;
  label: string;
  isBoolean?: boolean;
}

interface MasterCrudSplitPageProps {
  title: string;
  addHeading: string;
  editHeading: string;
  listHeading: string;
  endpoint: string;
  fields: MasterFieldDef[];
  columns: MasterColumnDef[];
}

export default function MasterCrudSplitPage({
  title,
  addHeading,
  editHeading,
  listHeading,
  endpoint,
  fields,
  columns,
}: MasterCrudSplitPageProps) {
  const buildInitialForm = useCallback(() => {
    const initial: Record<string, string | boolean> = {};
    fields.forEach((f) => {
      if (f.type === "boolean") {
        initial[f.key] = f.defaultValue !== undefined ? Boolean(f.defaultValue) : true;
      } else {
        initial[f.key] = f.defaultValue !== undefined ? String(f.defaultValue) : "";
      }
    });
    return initial;
  }, [fields]);

  const [form, setForm] = useState<Record<string, string | boolean>>(buildInitialForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [page, setPage] = useState(1);
  const limit = 20;
  const [total, setTotal] = useState(0);

  const [loading, setLoading] = useState(true);
  const reqIdRef = useRef(0);
  const appliedReqIdRef = useRef(0);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<string | null>(null);

  function clearFieldError(key: string) {
    setFieldErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  const fetchRows = useCallback(async () => {
    const reqId = ++reqIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(limit),
      });
      if (appliedSearch.trim()) params.set("search", appliedSearch.trim());
      const res = await fetch(`${endpoint}?${params.toString()}`, {
        headers: getClientAuthHeaders(),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || `Failed to load records (${res.status})`);
      }
      if (reqId < appliedReqIdRef.current) return;
      appliedReqIdRef.current = reqId;
      setRows(Array.isArray(json.data) ? json.data : []);
      setTotal(Number(json.total ?? 0));
    } catch (err) {
      if (reqId < appliedReqIdRef.current) return;
      setError(err instanceof Error ? err.message : "Failed to load records");
      setRows([]);
    } finally {
      if (reqId === reqIdRef.current) setLoading(false);
    }
  }, [endpoint, page, appliedSearch]);

  useEffect(() => {
    fetchRows();
  }, [fetchRows]);

  useEffect(() => {
    const q = search.trim();
    if (q.length > 0 && q.length < 3) return;
    const t = window.setTimeout(() => {
      setPage(1);
      setAppliedSearch(search);
    }, 300);
    return () => window.clearTimeout(t);
  }, [search]);

  function resetForm() {
    setEditingId(null);
    setForm(buildInitialForm());
    setFieldErrors({});
  }

  function startEdit(row: Record<string, unknown>) {
    setEditingId(Number(row._id));
    const next: Record<string, string | boolean> = {};
    fields.forEach((f) => {
      const val = row[f.key];
      if (f.type === "boolean") {
        next[f.key] = val === undefined ? true : Boolean(val);
      } else {
        next[f.key] = val !== undefined && val !== null ? String(val) : "";
      }
    });
    setForm(next);
    setError(null);
    setFieldErrors({});
  }

  const validationIssues: ValidationIssue[] = [];
  fields.forEach((f) => {
    if (fieldErrors[f.key]) {
      validationIssues.push({
        field: f.key,
        label: f.label,
        message: fieldErrors[f.key],
      });
    }
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const errors: Record<string, string> = {};
    let firstField: string | null = null;
    for (const f of fields) {
      if (f.required && f.type !== "boolean") {
        const val = String(form[f.key] ?? "").trim();
        if (!val) {
          errors[f.key] = `${f.label} is required`;
          firstField ||= f.key;
        }
      }
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      if (firstField) focusValidationField(firstField);
      return;
    }
    setFieldErrors({});

    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {};
      fields.forEach((f) => {
        if (f.type === "boolean") {
          payload[f.key] = Boolean(form[f.key]);
        } else {
          const val = String(form[f.key] ?? "").trim().toUpperCase();
          payload[f.key] = val || undefined;
        }
      });

      const url = editingId ? `${endpoint}/${editingId}` : endpoint;
      const method = editingId ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          ...getClientAuthHeaders(),
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || json?.message || `Failed to save (${res.status})`);
      }

      setToast(editingId ? "Updated successfully" : "Saved successfully");
      window.setTimeout(() => setToast(null), 2500);
      resetForm();
      if (page !== 1) setPage(1);
      else fetchRows();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(row: Record<string, unknown>) {
    const id = Number(row._id);
    const label = String(row.name || `#${id}`);
    if (!window.confirm(`Delete "${label}"?`)) return;
    setDeletingId(id);
    setError(null);
    try {
      const res = await fetch(`${endpoint}/${id}`, {
        method: "DELETE",
        headers: getClientAuthHeaders(),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || "Failed to delete record");
      }
      if (editingId === id) resetForm();
      fetchRows();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete record");
    } finally {
      setDeletingId(null);
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="min-h-[calc(100vh-140px)] bg-white p-6">
      <h1 className="mb-5 text-[26px] font-semibold tracking-tight text-slate-900">
        {title}
      </h1>

      <SuccessAlert
        className="mb-4"
        message={toast}
        onDismiss={() => setToast(null)}
      />

      <ValidationAlert
        className="mb-4"
        message={error}
        issues={validationIssues}
        onDismiss={() => {
          setError(null);
          setFieldErrors({});
        }}
      />

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: Add / Edit Form */}
        <div className="min-w-0 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-[12.5px] font-bold uppercase tracking-wide text-slate-800">
              {editingId ? editHeading : addHeading}
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-medium text-slate-500 hover:text-slate-800"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {fields.map((f) => (
              <div key={f.key} className="grid grid-cols-12 items-start gap-3">
                <label className="col-span-4 pt-2 text-[12px] font-medium text-slate-700">
                  {f.label}
                  {f.required && <span className="ml-0.5 text-red-500">*</span>}
                </label>
                <div className="col-span-8">
                  {f.type === "textarea" ? (
                    <textarea
                      data-validation-field={f.key}
                      rows={3}
                      value={String(form[f.key] ?? "")}
                      onChange={(e) => {
                        if (error) setError(null);
                        clearFieldError(f.key);
                        setForm((prev) => ({ ...prev, [f.key]: e.target.value }));
                      }}
                      placeholder={f.placeholder}
                      className={`w-full rounded border px-3 py-2 text-[12px] ${fieldControlClass(
                        Boolean(fieldErrors[f.key])
                      )}`}
                    />
                  ) : f.type === "boolean" ? (
                    <select
                      data-validation-field={f.key}
                      value={form[f.key] ? "YES" : "NO"}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          [f.key]: e.target.value === "YES",
                        }))
                      }
                      className={`h-9 w-full rounded border px-3 text-[12px] ${fieldControlClass(false)}`}
                    >
                      <option value="YES">YES</option>
                      <option value="NO">NO</option>
                    </select>
                  ) : (
                    <input
                      data-validation-field={f.key}
                      type="text"
                      value={String(form[f.key] ?? "")}
                      onChange={(e) => {
                        if (error) setError(null);
                        clearFieldError(f.key);
                        setForm((prev) => ({ ...prev, [f.key]: e.target.value }));
                      }}
                      placeholder={f.placeholder}
                      className={`h-9 w-full rounded border px-3 text-[12px] ${fieldControlClass(
                        Boolean(fieldErrors[f.key])
                      )}`}
                    />
                  )}
                  <FieldError message={fieldErrors[f.key]} />
                </div>
              </div>
            ))}

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={submitting}
                className="btn-add h-9 min-w-[130px] px-6"
              >
                {submitting ? "Saving..." : editingId ? "Update" : "Submit"}
              </button>
            </div>
          </form>
        </div>

        {/* Right: List Table */}
        <div className="min-w-0 lg:col-span-7">
          <h2 className="mb-3 text-[12.5px] font-bold uppercase tracking-wide text-slate-800">
            {listHeading}
          </h2>

          <div className="mb-3">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="SEARCH FOR..."
              className="h-9 w-full rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 focus:border-[#2563eb] focus:outline-none"
            />
          </div>

          <div className="overflow-x-auto border border-slate-200">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-white text-[10.5px] font-bold uppercase tracking-wide text-slate-700">
                  <th className="w-12 border-r border-slate-200 px-3 py-3 text-center" />
                  {columns.map((col) => (
                    <th
                      key={col.key}
                      className="border-r border-slate-200 px-3 py-3"
                    >
                      {col.label}
                    </th>
                  ))}
                  <th className="w-20 px-3 py-3 text-center">DELETE</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-[12px] text-slate-700">
                {loading ? (
                  <tr>
                    <td
                      colSpan={columns.length + 2}
                      className="py-10 text-center text-sm text-slate-500"
                    >
                      Loading...
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={columns.length + 2}
                      className="py-8 text-center text-sm text-slate-500"
                    >
                      No records found.
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => {
                    const id = Number(row._id);
                    return (
                      <tr key={id} className="hover:bg-slate-50/70">
                        <td className="border-r border-slate-200 px-3 py-2.5 text-center">
                          <button
                            type="button"
                            onClick={() => startEdit(row)}
                            title="Edit"
                            className="inline-flex items-center justify-center text-emerald-600 hover:text-emerald-800"
                          >
                            <svg
                              className="h-4 w-4"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                              strokeWidth={2}
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                              />
                            </svg>
                          </button>
                        </td>
                        {columns.map((col) => {
                          const val = row[col.key];
                          const display = col.isBoolean
                            ? val
                              ? "YES"
                              : "NO"
                            : val !== undefined && val !== null
                              ? String(val)
                              : "";
                          return (
                            <td
                              key={col.key}
                              className="border-r border-slate-200 px-3 py-2.5 uppercase"
                            >
                              {display}
                            </td>
                          );
                        })}
                        <td className="px-3 py-2.5 text-center">
                          <button
                            type="button"
                            disabled={deletingId === id}
                            onClick={() => handleDelete(row)}
                            title="Delete"
                            className="inline-flex h-7 w-9 items-center justify-center rounded bg-[#dc2626] text-white transition-colors hover:bg-red-700 disabled:opacity-50"
                          >
                            <svg
                              className="h-3.5 w-3.5"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                              strokeWidth={2}
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                              />
                            </svg>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-[12px] text-slate-600">
            <span>
              Showing{" "}
              <strong className="font-semibold text-slate-800">
                {total === 0 ? 0 : (page - 1) * limit + 1}
              </strong>{" "}
              to{" "}
              <strong className="font-semibold text-slate-800">
                {Math.min(page * limit, total)}
              </strong>{" "}
              of{" "}
              <strong className="font-semibold text-slate-800">{total}</strong>{" "}
              entries
            </span>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1 || loading}
                className="h-8 rounded border border-slate-200 bg-white px-3 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Previous
              </button>
              <span className="inline-flex h-8 min-w-[32px] items-center justify-center rounded bg-[#2563eb] px-2.5 font-semibold text-white">
                {page}
              </span>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages || loading}
                className="h-8 rounded border border-slate-200 bg-white px-3 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import React, { useCallback, useEffect, useState } from "react";
import { getClientAuthHeaders } from "@/utils/clientAuth";
import { useLiveRefresh } from "@/components/RealtimeProvider";
import { ACCESS_AREAS, accessLabel } from "@/utils/permissions";

const ROLES = ["ADMIN", "MANAGER", "SALES", "TELECALLER", "STAFF"];
const EMPLOYEE_TYPES = [
  { value: "SHOP", label: "SHOP EMPLOYEE" },
  { value: "GODOWN", label: "GODOWN EMPLOYEE" },
] as const;
const ACCESS_OPTIONS: readonly string[] = ACCESS_AREAS;

interface UserRow {
  _id: number;
  fullName: string;
  contactNo?: string;
  username: string;
  role: string;
  employeeType?: "SHOP" | "GODOWN" | "";
  permissionType: "ALL" | "CUSTOM";
  access?: string[];
  isActive: boolean;
}

export default function UserMasterPage() {
  const [fullName, setFullName] = useState("");
  const [contactNo, setContactNo] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("");
  const [employeeType, setEmployeeType] = useState<"" | "SHOP" | "GODOWN">("");
  const [permissionType, setPermissionType] = useState<"" | "ALL" | "CUSTOM">("");
  const [access, setAccess] = useState<string[]>([]);
  const [editingId, setEditingId] = useState<number | null>(null);

  const [rows, setRows] = useState<UserRow[]>([]);
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [page, setPage] = useState(1);
  const limit = 20;
  const [total, setTotal] = useState(0);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(limit),
      });
      if (appliedSearch.trim()) params.set("search", appliedSearch.trim());
      const res = await fetch(`/api/users?${params.toString()}`, {
        headers: getClientAuthHeaders(),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || `Failed to load users (${res.status})`);
      }
      setRows(Array.isArray(json.data) ? json.data : []);
      setTotal(Number(json.total ?? 0));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load users");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [page, appliedSearch]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  useLiveRefresh("users", fetchUsers, { paused: Boolean(editingId) });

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
    setFullName("");
    setContactNo("");
    setUsername("");
    setPassword("");
    setRole("");
    setEmployeeType("");
    setPermissionType("");
    setAccess([]);
  }

  function startEdit(u: UserRow) {
    setEditingId(u._id);
    setFullName(u.fullName || "");
    setContactNo(u.contactNo || "");
    setUsername(u.username || "");
    setPassword("");
    setRole(u.role || "");
    setEmployeeType(
      u.employeeType === "SHOP" || u.employeeType === "GODOWN"
        ? u.employeeType
        : "",
    );
    setPermissionType(u.permissionType || "ALL");
    setAccess(Array.isArray(u.access) ? u.access : []);
    setError(null);
  }

  function toggleAccess(item: string) {
    setAccess((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!fullName.trim()) {
      setError("Full Name is required.");
      return;
    }
    if (!username.trim()) {
      setError("Username is required.");
      return;
    }
    if (!editingId && !password) {
      setError("Password is required.");
      return;
    }
    if (!role) {
      setError("User Role is required.");
      return;
    }
    if (!permissionType) {
      setError("Permission Type is required.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = {
        fullName: fullName.trim(),
        contactNo: contactNo.trim() || undefined,
        username: username.trim(),
        role,
        employeeType: employeeType || "",
        permissionType,
        access: permissionType === "CUSTOM" ? access : [],
      };
      if (password) payload.password = password;

      const url = editingId ? `/api/users/${editingId}` : "/api/users";
      const method = editingId ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          ...getClientAuthHeaders(),
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || `Failed to save user (${res.status})`);
      }

      setToast(editingId ? "User updated successfully" : "User created successfully");
      window.setTimeout(() => setToast(null), 2500);
      resetForm();
      if (page !== 1) setPage(1);
      else fetchUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save user");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleActive(u: UserRow) {
    setTogglingId(u._id);
    setError(null);
    try {
      const res = await fetch(`/api/users/${u._id}/active`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getClientAuthHeaders(),
        },
        body: JSON.stringify({ isActive: !u.isActive }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || "Failed to update user status");
      }
      setRows((prev) =>
        prev.map((row) =>
          row._id === u._id ? { ...row, isActive: !u.isActive } : row
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update status");
    } finally {
      setTogglingId(null);
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="min-h-[calc(100vh-140px)] bg-white p-6">
      <h1 className="mb-5 text-[26px] font-semibold tracking-tight text-slate-900">
        User
      </h1>

      {toast && (
        <div className="mb-4 rounded border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-medium text-emerald-700">
          {toast}
        </div>
      )}

      {error && (
        <div className="mb-4 rounded border border-red-200 bg-red-50 px-4 py-2 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: Add / Edit User */}
        <div className="min-w-0 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-[12.5px] font-bold uppercase tracking-wide text-slate-800">
              {editingId ? "EDIT USER" : "ADD USER"}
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

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-12 items-center gap-3">
              <label className="col-span-4 text-[12px] font-medium text-slate-700">
                Full Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="FULL NAME"
                className="col-span-8 h-9 rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 focus:border-[#5b4ce6] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-12 items-center gap-3">
              <label className="col-span-4 text-[12px] font-medium text-slate-700">
                Contact No.
              </label>
              <input
                type="text"
                value={contactNo}
                onChange={(e) => setContactNo(e.target.value)}
                placeholder="CONTACT NO."
                className="col-span-8 h-9 rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 focus:border-[#5b4ce6] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-12 items-center gap-3">
              <label className="col-span-4 text-[12px] font-medium text-slate-700">
                Username <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="USERNAME"
                className="col-span-8 h-9 rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 focus:border-[#5b4ce6] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-12 items-center gap-3">
              <label className="col-span-4 text-[12px] font-medium text-slate-700">
                Password {!editingId && <span className="text-red-500">*</span>}
              </label>
              <input
                type="password"
                data-no-uppercase="true"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={editingId ? "LEAVE BLANK TO KEEP" : "PASSWORD"}
                className="col-span-8 h-9 rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 focus:border-[#5b4ce6] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-12 items-center gap-3">
              <label className="col-span-4 text-[12px] font-medium text-slate-700">
                User Role <span className="text-red-500">*</span>
              </label>
              <select
                value={role}
                onChange={(e) => {
                  const nextRole = e.target.value;
                  setRole(nextRole);
                  if (nextRole === "ADMIN") {
                    setPermissionType("ALL");
                    setAccess([]);
                  }
                }}
                className="col-span-8 h-9 rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 focus:border-[#5b4ce6] focus:outline-none"
              >
                <option value="">SELECT USER ROLE</option>
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-12 items-center gap-3">
              <label className="col-span-4 text-[12px] font-medium text-slate-700">
                Employee Type
              </label>
              <select
                value={employeeType}
                onChange={(e) =>
                  setEmployeeType(e.target.value as "" | "SHOP" | "GODOWN")
                }
                className="col-span-8 h-9 rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 focus:border-[#5b4ce6] focus:outline-none"
              >
                <option value="">SELECT EMPLOYEE TYPE</option>
                {EMPLOYEE_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-12 items-center gap-3">
              <label className="col-span-4 text-[12px] font-medium text-slate-700">
                Permission Type<span className="text-red-500">*</span>
              </label>
              <div className="col-span-8">
                <select
                  value={role === "ADMIN" ? "ALL" : permissionType}
                  disabled={role === "ADMIN"}
                  onChange={(e) =>
                    setPermissionType(e.target.value as "" | "ALL" | "CUSTOM")
                  }
                  className="h-9 w-full rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 focus:border-[#5b4ce6] focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600"
                >
                  <option value="">SELECT PERMSSION TYPE</option>
                  <option value="ALL">ALL</option>
                  <option value="CUSTOM">CUSTOM</option>
                </select>
                {role === "ADMIN" && (
                  <p className="mt-1 text-[10.5px] font-medium text-emerald-700">
                    Admin automatically has all permissions.
                  </p>
                )}
              </div>
            </div>

            {role !== "ADMIN" && permissionType === "CUSTOM" && (
              <div className="grid grid-cols-12 items-start gap-3">
                <label className="col-span-4 pt-1 text-[12px] font-medium text-slate-700">
                  User Access
                </label>
                <div className="col-span-8 rounded border border-slate-200 p-3">
                  <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-1.5 text-[10.5px]">
                    <span className="font-semibold text-slate-500">
                      {access.length} / {ACCESS_OPTIONS.length} selected
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setAccess([...ACCESS_OPTIONS])}
                        className="font-semibold text-[#5b4ce6] hover:underline"
                      >
                        Select All
                      </button>
                      <button
                        type="button"
                        onClick={() => setAccess([])}
                        className="font-semibold text-slate-500 hover:underline"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {ACCESS_OPTIONS.map((item) => (
                      <label
                        key={item}
                        className="flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-700"
                      >
                        <input
                          type="checkbox"
                          checked={access.includes(item)}
                          onChange={() => toggleAccess(item)}
                          className="h-3.5 w-3.5 accent-[#5b4ce6]"
                        />
                        <span>{accessLabel(item)}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={submitting}
                className="h-9 min-w-[130px] rounded bg-[#5b4ce6] px-6 text-[12.5px] font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-60"
              >
                {submitting ? "Saving..." : editingId ? "Update" : "Submit"}
              </button>
            </div>
          </form>
        </div>

        {/* Right: List Users */}
        <div className="min-w-0 lg:col-span-7">
          <h2 className="mb-3 text-[12.5px] font-bold uppercase tracking-wide text-slate-800">
            LIST USER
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
                  <th className="border-r border-slate-200 px-3 py-3">USER NAME</th>
                  <th className="border-r border-slate-200 px-3 py-3">NAME</th>
                  <th className="border-r border-slate-200 px-3 py-3">USER ACCESS</th>
                  <th className="w-28 px-3 py-3 text-center">STATUS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-[12px] text-slate-700">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-sm text-slate-500">
                      Loading users...
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-sm text-slate-500">
                      No users found.
                    </td>
                  </tr>
                ) : (
                  rows.map((u) => (
                    <tr key={u._id} className="align-top hover:bg-slate-50/70">
                      <td className="border-r border-slate-200 px-3 py-3 text-center">
                        <button
                          type="button"
                          onClick={() => startEdit(u)}
                          title="Edit User"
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
                      <td className="border-r border-slate-200 px-3 py-3">
                        <div className="uppercase text-slate-800">{u.username}</div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] font-bold uppercase text-slate-700">
                          <span>{u.role}</span>
                          {u.employeeType && (
                            <span
                              className={`rounded px-1.5 py-0.5 text-[9.5px] font-bold ${
                                u.employeeType === "SHOP"
                                  ? "bg-emerald-100 text-emerald-700"
                                  : "bg-blue-100 text-blue-700"
                              }`}
                            >
                              {u.employeeType === "SHOP"
                                ? "SHOP EMPLOYEE"
                                : "GODOWN EMPLOYEE"}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="border-r border-slate-200 px-3 py-3 uppercase">
                        {u.fullName}
                      </td>
                      <td className="border-r border-slate-200 px-3 py-3 text-[10.5px] leading-relaxed text-slate-700">
                        {u.permissionType === "ALL"
                          ? "ALL"
                          : Array.isArray(u.access) && u.access.length > 0
                            ? u.access.map(accessLabel).join(", ")
                            : ""}
                      </td>
                      <td className="px-3 py-3 text-center">
                        <button
                          type="button"
                          disabled={togglingId === u._id}
                          onClick={() => handleToggleActive(u)}
                          className={`inline-flex items-center gap-1 rounded px-3 py-1.5 text-[11px] font-semibold text-white transition-colors disabled:opacity-50 ${
                            u.isActive
                              ? "bg-[#2563eb] hover:bg-blue-700"
                              : "bg-[#dc2626] hover:bg-red-700"
                          }`}
                        >
                          {u.isActive ? "✓ Active" : "× Deactive"}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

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

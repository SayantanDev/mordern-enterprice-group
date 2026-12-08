"use client";

import React, { useCallback, useEffect, useState } from "react";
import { getClientAuthHeaders } from "@/utils/clientAuth";
import { ACCESS_AREAS, type AuthUser } from "@/utils/permissions";

interface UserRecord extends AuthUser {
  mustResetPassword?: boolean;
  createdAt?: string;
}

const ROLE_OPTIONS = ["ADMIN", "MANAGER", "SALES", "STAFF", "TELECALLER"];

interface UserFormState {
  id?: number;
  fullName: string;
  username: string;
  password: string;
  contactNo: string;
  empId: string;
  role: string;
  permissionType: "ALL" | "CUSTOM";
  access: string[];
}

const EMPTY_FORM: UserFormState = {
  fullName: "",
  username: "",
  password: "",
  contactNo: "",
  empId: "",
  role: "STAFF",
  permissionType: "CUSTOM",
  access: [],
};

export default function UserManagementPage() {
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<UserFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  }

  const fetchUsers = useCallback(async (q = "") => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: "200" });
      if (q.trim()) params.set("search", q.trim());
      const res = await fetch(`/api/users?${params.toString()}`, {
        headers: getClientAuthHeaders(),
        cache: "no-store",
      });
      const json = (await res.json().catch(() => ({}))) as {
        data?: UserRecord[];
        message?: string;
      };
      if (!res.ok) throw new Error(json.message || "Failed to load users");
      setUsers(json.data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load users");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/users?limit=200", {
      headers: getClientAuthHeaders(),
      cache: "no-store",
    })
      .then(async (res) => {
        const json = (await res.json().catch(() => ({}))) as {
          data?: UserRecord[];
          message?: string;
        };
        if (!res.ok) throw new Error(json.message || "Failed to load users");
        return json.data || [];
      })
      .then((data) => {
        if (active) setUsers(data);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load users");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function openCreate() {
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(u: UserRecord) {
    setForm({
      id: u._id,
      fullName: u.fullName || "",
      username: u.username || "",
      password: "",
      contactNo: u.contactNo || "",
      empId: u.empId || "",
      role: u.role || "STAFF",
      permissionType: u.permissionType === "ALL" ? "ALL" : "CUSTOM",
      access: Array.isArray(u.access) ? u.access : [],
    });
    setFormError(null);
    setModalOpen(true);
  }

  function toggleAccessArea(area: string) {
    setForm((prev) => ({
      ...prev,
      access: prev.access.includes(area)
        ? prev.access.filter((a) => a !== area)
        : [...prev.access, area],
    }));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const isEdit = Boolean(form.id);

    if (!form.fullName.trim() || !form.username.trim()) {
      setFormError("Full name and username are required.");
      return;
    }
    if (!isEdit && form.password.length < 6) {
      setFormError("Password must be at least 6 characters.");
      return;
    }
    if (isEdit && form.password && form.password.length < 6) {
      setFormError("New password must be at least 6 characters.");
      return;
    }

    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        fullName: form.fullName.trim(),
        username: form.username.trim(),
        contactNo: form.contactNo.trim() || undefined,
        empId: form.empId.trim() || undefined,
        role: form.role,
        permissionType: form.role === "ADMIN" ? "ALL" : form.permissionType,
        access:
          form.role === "ADMIN" || form.permissionType === "ALL"
            ? [...ACCESS_AREAS]
            : form.access,
      };
      if (form.password) payload.password = form.password;

      const res = await fetch(isEdit ? `/api/users/${form.id}` : "/api/users", {
        method: isEdit ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
          ...getClientAuthHeaders(),
        },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) throw new Error(json.message || "Failed to save user");

      setModalOpen(false);
      showToast(isEdit ? "User updated" : "User created");
      fetchUsers(search);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save user");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(u: UserRecord) {
    try {
      const res = await fetch(`/api/users/${u._id}/active`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getClientAuthHeaders(),
        },
        body: JSON.stringify({ isActive: !u.isActive }),
      });
      const json = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) throw new Error(json.message || "Failed to update status");
      setUsers((prev) =>
        prev.map((row) =>
          row._id === u._id ? { ...row, isActive: !u.isActive } : row
        )
      );
      showToast(`${u.username} ${!u.isActive ? "activated" : "deactivated"}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to update status");
    }
  }

  const allChecked = form.role === "ADMIN" || form.permissionType === "ALL";

  return (
    <div className="bg-white px-5 py-6 sm:px-8">
      {toast && (
        <div className="fixed right-5 bottom-5 z-50 rounded-md bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg">
          {toast}
        </div>
      )}

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-slate-900">
            User &amp; Role Management
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Manage login accounts, roles, passwords, and module permissions.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="btn-add"
        >
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.4}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
          </svg>
          <span>Add User</span>
        </button>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          fetchUsers(search);
        }}
        className="mb-5 flex flex-wrap items-center gap-3"
      >
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by full name, username, contact..."
          className="input-premium min-w-[240px] flex-1"
        />
        <button
          type="submit"
          className="btn-search"
        >
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          Search
        </button>
      </form>

      {error && (
        <div className="mb-4 rounded border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      <div className="overflow-x-auto border border-slate-200">
        <table className="w-full min-w-[820px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[10.5px] font-bold uppercase tracking-wide text-slate-700">
              <th className="border-r border-slate-200 px-3 py-3">ID</th>
              <th className="border-r border-slate-200 px-3 py-3">USERNAME</th>
              <th className="border-r border-slate-200 px-3 py-3">FULL NAME</th>
              <th className="border-r border-slate-200 px-3 py-3">ROLE</th>
              <th className="border-r border-slate-200 px-3 py-3">PERMISSIONS</th>
              <th className="border-r border-slate-200 px-3 py-3">STATUS</th>
              <th className="px-3 py-3 text-right">ACTIONS</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-[12px]">
            {loading ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                  Loading users...
                </td>
              </tr>
            ) : users.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-sm text-slate-500">
                  No users found.
                </td>
              </tr>
            ) : (
              users.map((u) => (
                <tr key={u._id} className="hover:bg-slate-50/70">
                  <td className="border-r border-slate-200 px-3 py-3 font-mono text-slate-500">
                    #{u._id}
                  </td>
                  <td className="border-r border-slate-200 px-3 py-3 font-semibold text-slate-900">
                    {u.username}
                  </td>
                  <td className="border-r border-slate-200 px-3 py-3 text-slate-700">
                    {u.fullName}
                  </td>
                  <td className="border-r border-slate-200 px-3 py-3">
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[10.5px] font-bold uppercase text-slate-700">
                      {u.role}
                    </span>
                  </td>
                  <td className="border-r border-slate-200 px-3 py-3">
                    {u.role === "ADMIN" || u.permissionType === "ALL" ? (
                      <span className="rounded bg-amber-50 px-2 py-0.5 text-[10.5px] font-semibold text-amber-800 ring-1 ring-amber-500/20">
                        ALL ACCESS
                      </span>
                    ) : u.access?.length ? (
                      <div className="flex flex-wrap gap-1">
                        {u.access.map((a) => (
                          <span
                            key={a}
                            className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600"
                          >
                            {a}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-[11px] text-slate-400">None</span>
                    )}
                  </td>
                  <td className="border-r border-slate-200 px-3 py-3">
                    <button
                      type="button"
                      onClick={() => handleToggleActive(u)}
                      className={`rounded px-2.5 py-1 text-[10.5px] font-semibold uppercase ${
                        u.isActive
                          ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-200"
                          : "bg-red-100 text-red-700 hover:bg-red-200"
                      }`}
                    >
                      {u.isActive ? "Active" : "Inactive"}
                    </button>
                  </td>
                  <td className="px-3 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => openEdit(u)}
                      className="rounded border border-slate-300 px-3 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div
          onClick={() => setModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg border border-slate-200 bg-white p-6 shadow-xl"
          >
            <h2 className="text-base font-bold text-slate-900">
              {form.id ? `Edit User #${form.id}` : "Create User"}
            </h2>

            {formError && (
              <div className="mt-3 rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {formError}
              </div>
            )}

            <form onSubmit={handleSave} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Full Name
                  </label>
                  <input
                    type="text"
                    value={form.fullName}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, fullName: e.target.value }))
                    }
                    className="h-9 w-full rounded border border-slate-300 px-3 text-sm focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Username
                  </label>
                  <input
                    type="text"
                    value={form.username}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, username: e.target.value }))
                    }
                    className="h-9 w-full rounded border border-slate-300 px-3 text-sm focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    {form.id ? "New Password (optional)" : "Password"}
                  </label>
                  <input
                    type="password"
                    value={form.password}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, password: e.target.value }))
                    }
                    placeholder={form.id ? "Leave blank to keep current" : "Min 6 characters"}
                    className="h-9 w-full rounded border border-slate-300 px-3 text-sm focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Contact No
                  </label>
                  <input
                    type="text"
                    value={form.contactNo}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, contactNo: e.target.value }))
                    }
                    className="h-9 w-full rounded border border-slate-300 px-3 text-sm focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Role
                  </label>
                  <select
                    value={form.role}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        role: e.target.value,
                        permissionType:
                          e.target.value === "ADMIN" ? "ALL" : p.permissionType,
                      }))
                    }
                    className="h-9 w-full rounded border border-slate-300 bg-white px-3 text-sm focus:border-amber-500 focus:outline-none"
                  >
                    {ROLE_OPTIONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Permission Type
                  </label>
                  <select
                    value={form.role === "ADMIN" ? "ALL" : form.permissionType}
                    disabled={form.role === "ADMIN"}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        permissionType: e.target.value as "ALL" | "CUSTOM",
                      }))
                    }
                    className="h-9 w-full rounded border border-slate-300 bg-white px-3 text-sm focus:border-amber-500 focus:outline-none disabled:bg-slate-100"
                  >
                    <option value="ALL">ALL (Full Module Access)</option>
                    <option value="CUSTOM">CUSTOM (Selected Areas)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-2 block text-xs font-semibold text-slate-700">
                  Module Access Areas
                </label>
                <div className="grid grid-cols-2 gap-2 rounded border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-3">
                  {ACCESS_AREAS.map((area) => {
                    const checked = allChecked || form.access.includes(area);
                    return (
                      <label
                        key={area}
                        className="flex cursor-pointer items-center gap-2 text-[11.5px] font-medium text-slate-700"
                      >
                        <input
                          type="checkbox"
                          disabled={allChecked}
                          checked={checked}
                          onChange={() => toggleAccessArea(area)}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                        />
                        <span>{area}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded border border-slate-300 px-4 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="btn-add"
                >
                  {saving ? "Saving..." : form.id ? "Save Changes" : "Create User"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

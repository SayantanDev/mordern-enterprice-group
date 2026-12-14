"use client";

import React, { useState } from "react";
import { getClientAuthHeaders } from "@/utils/clientAuth";
import {
  FieldError,
  SuccessAlert,
  ValidationAlert,
  ValidationIssue,
  fieldControlClass,
  focusValidationField,
} from "@/components/FormValidation";

export default function AddSupplierPage() {
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  function clearFieldError(key: string) {
    setFieldErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function validateForm() {
    const errors: Record<string, string> = {};
    let firstField: string | null = null;

    if (!name.trim()) {
      errors.name = "Supplier Name is required";
      firstField ||= "name";
    }
    if (mobile.trim() && !/^[0-9+\-\s()]{7,15}$/.test(mobile.trim())) {
      errors.mobile = "Enter a valid mobile number";
      firstField ||= "mobile";
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = "Enter a valid email address";
      firstField ||= "email";
    }

    return { errors, firstField };
  }

  const validationIssues: ValidationIssue[] = [];
  if (fieldErrors.name) {
    validationIssues.push({
      field: "name",
      label: "Supplier Name",
      message: fieldErrors.name,
    });
  }
  if (fieldErrors.mobile) {
    validationIssues.push({
      field: "mobile",
      label: "Mobile",
      message: fieldErrors.mobile,
    });
  }
  if (fieldErrors.email) {
    validationIssues.push({
      field: "email",
      label: "Email",
      message: fieldErrors.email,
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const { errors, firstField } = validateForm();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      if (firstField) focusValidationField(firstField);
      return;
    }
    setFieldErrors({});

    setSubmitting(true);
    try {
      const res = await fetch("/api/suppliers", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getClientAuthHeaders(),
        },
        body: JSON.stringify({
          name: name.trim(),
          mobile: mobile.trim(),
          email: email.trim(),
          address: address.trim(),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to add supplier");

      setName("");
      setMobile("");
      setEmail("");
      setAddress("");
      setSuccess("Supplier added successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add supplier");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="bg-white px-5 py-6 sm:px-8">
      <h1 className="mb-6 text-[22px] font-bold tracking-tight text-slate-900">
        Add Supplier
      </h1>

      <ValidationAlert
        className="mb-5"
        message={error}
        issues={validationIssues}
        onDismiss={() => {
          setError(null);
          setFieldErrors({});
        }}
      />

      <SuccessAlert
        className="mb-5"
        message={success}
        onDismiss={() => setSuccess(null)}
      />

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="grid grid-cols-1 gap-x-10 gap-y-4 lg:grid-cols-2">
          <div className="grid grid-cols-12 items-start gap-3">
            <label className="col-span-4 pt-2 text-[12px] font-medium text-slate-700">
              Supplier Name <span className="text-red-500">*</span>
            </label>
            <div className="col-span-8">
              <input
                data-validation-field="name"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  clearFieldError("name");
                }}
                placeholder="SUPPLIER NAME"
                className={`h-9 w-full rounded border px-3 text-[12px] ${fieldControlClass(
                  Boolean(fieldErrors.name)
                )}`}
              />
              <FieldError message={fieldErrors.name} />
            </div>
          </div>

          <div className="grid grid-cols-12 items-start gap-3">
            <label className="col-span-4 pt-2 text-[12px] font-medium text-slate-700">
              Mobile Number
            </label>
            <div className="col-span-8">
              <input
                data-validation-field="mobile"
                type="text"
                value={mobile}
                onChange={(e) => {
                  setMobile(e.target.value);
                  clearFieldError("mobile");
                }}
                placeholder="MOBILE NUMBER"
                className={`h-9 w-full rounded border px-3 text-[12px] ${fieldControlClass(
                  Boolean(fieldErrors.mobile)
                )}`}
              />
              <FieldError message={fieldErrors.mobile} />
            </div>
          </div>

          <div className="grid grid-cols-12 items-start gap-3">
            <label className="col-span-4 pt-2 text-[12px] font-medium text-slate-700">
              Email id
            </label>
            <div className="col-span-8">
              <input
                data-validation-field="email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  clearFieldError("email");
                }}
                placeholder="EMAIL ID"
                className={`h-9 w-full rounded border px-3 text-[12px] ${fieldControlClass(
                  Boolean(fieldErrors.email)
                )}`}
              />
              <FieldError message={fieldErrors.email} />
            </div>
          </div>

          <div className="grid grid-cols-12 items-center gap-3">
            <label className="col-span-4 text-[12px] font-medium text-slate-700">
              Address
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="ADDRESS"
              className={`col-span-8 h-9 rounded border px-3 text-[12px] ${fieldControlClass(false)}`}
            />
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={submitting}
            className="btn-add h-10 w-full max-w-[260px]"
          >
            {submitting ? "Submitting..." : "Submit"}
          </button>
        </div>
      </form>
    </div>
  );
}

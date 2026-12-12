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

export default function AddReferredByPage() {
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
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
      errors.name = "Referred By Name is required";
      firstField ||= "name";
    }
    if (!mobile.trim()) {
      errors.mobile = "Mobile Number is required";
      firstField ||= "mobile";
    } else if (!/^[0-9+\-\s()]{7,15}$/.test(mobile.trim())) {
      errors.mobile = "Enter a valid mobile number";
      firstField ||= "mobile";
    }

    return { errors, firstField };
  }

  const validationIssues: ValidationIssue[] = [];
  if (fieldErrors.name) {
    validationIssues.push({
      field: "name",
      label: "Referred By Name",
      message: fieldErrors.name,
    });
  }
  if (fieldErrors.mobile) {
    validationIssues.push({
      field: "mobile",
      label: "Mobile Number",
      message: fieldErrors.mobile,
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
      const res = await fetch("/api/referred-by", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getClientAuthHeaders(),
        },
        body: JSON.stringify({
          name: name.trim(),
          mobile: mobile.trim(),
          address: address.trim(),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to add referrer");

      setName("");
      setMobile("");
      setAddress("");
      setSuccess("Referred By added successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add referrer");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="bg-white px-5 py-6 sm:px-8">
      <h1 className="mb-6 text-[22px] font-bold tracking-tight text-slate-900">
        Add Referred By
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
              Referred By Name <span className="text-red-500">*</span>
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
                placeholder="REFERRED BY NAME"
                className={`h-9 w-full rounded border px-3 text-[12px] ${fieldControlClass(
                  Boolean(fieldErrors.name)
                )}`}
              />
              <FieldError message={fieldErrors.name} />
            </div>
          </div>

          <div className="grid grid-cols-12 items-start gap-3">
            <label className="col-span-4 pt-2 text-[12px] font-medium text-slate-700">
              Mobile Number <span className="text-red-500">*</span>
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

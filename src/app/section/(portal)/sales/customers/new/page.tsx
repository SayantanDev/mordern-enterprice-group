"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { getClientAuthHeaders } from "@/utils/clientAuth";
import {
  FieldError,
  ValidationAlert,
  ValidationIssue,
  fieldControlClass,
  focusValidationField,
} from "@/components/FormValidation";

export default function AddCustomerPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [type, setType] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
      errors.name = "Customer Name is required";
      firstField ||= "name";
    }
    if (!mobile.trim()) {
      errors.mobile = "Mobile Number is required";
      firstField ||= "mobile";
    } else if (!/^[0-9+\-\s()]{7,15}$/.test(mobile.trim())) {
      errors.mobile = "Enter a valid mobile number";
      firstField ||= "mobile";
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = "Enter a valid email address";
      firstField ||= "email";
    }
    if (!type) {
      errors.type = "Customer Type is required";
      firstField ||= "type";
    }

    return { errors, firstField };
  }

  const validationIssues: ValidationIssue[] = [];
  if (fieldErrors.name) {
    validationIssues.push({
      field: "name",
      label: "Customer Name",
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
  if (fieldErrors.email) {
    validationIssues.push({
      field: "email",
      label: "Email",
      message: fieldErrors.email,
    });
  }
  if (fieldErrors.type) {
    validationIssues.push({
      field: "type",
      label: "Type",
      message: fieldErrors.type,
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const { errors, firstField } = validateForm();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      if (firstField) focusValidationField(firstField);
      return;
    }
    setFieldErrors({});

    setSubmitting(true);
    try {
      const res = await fetch("/api/customers", {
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
          type,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Failed to add customer");
      }

      router.push("/section/sales/customers");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add customer");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="bg-white px-5 py-6 sm:px-8">
      <h1 className="mb-6 text-[22px] font-bold tracking-tight text-slate-900">
        Add Customer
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

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="grid grid-cols-1 gap-x-10 gap-y-4 lg:grid-cols-2">
          {/* Customer Name */}
          <div className="grid grid-cols-12 items-start gap-3">
            <label className="col-span-4 pt-2 text-[12px] font-medium text-slate-700">
              Customer Name <span className="text-red-500">*</span>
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
                placeholder="CUSTOMER NAME"
                className={`h-9 w-full rounded border px-3 text-[12px] ${fieldControlClass(
                  Boolean(fieldErrors.name)
                )}`}
              />
              <FieldError message={fieldErrors.name} />
            </div>
          </div>

          {/* Mobile Number */}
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

          {/* Email id */}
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

          {/* Address */}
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

          {/* Type */}
          <div className="grid grid-cols-12 items-start gap-3">
            <label className="col-span-4 pt-2 text-[12px] font-medium text-slate-700">
              Type <span className="text-red-500">*</span>
            </label>
            <div className="col-span-8">
              <select
                data-validation-field="type"
                value={type}
                onChange={(e) => {
                  setType(e.target.value);
                  clearFieldError("type");
                }}
                className={`h-9 w-full rounded border px-3 text-[12px] ${fieldControlClass(
                  Boolean(fieldErrors.type)
                )}`}
              >
                <option value="">SELECT TYPE</option>
                <option value="CASH">CASH</option>
                <option value="CREDIT">CREDIT</option>
              </select>
              <FieldError message={fieldErrors.type} />
            </div>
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

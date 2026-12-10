"use client";

import React, { useEffect, useState } from "react";
import { getClientAuthHeaders } from "@/utils/clientAuth";

export default function CompanyDetailsPage() {
  const [name, setName] = useState("");
  const [state, setState] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [phone2, setPhone2] = useState("");
  const [gstin, setGstin] = useState("");
  const [purchasePrefix, setPurchasePrefix] = useState("");
  const [purchaseSequence, setPurchaseSequence] = useState("");
  const [salesPrefix, setSalesPrefix] = useState("");
  const [salesSequence, setSalesSequence] = useState("");
  const [isdCode, setIsdCode] = useState("");
  const [logo, setLogo] = useState("");
  const [headerContent, setHeaderContent] = useState("");
  const [terms, setTerms] = useState("");
  const [bankName, setBankName] = useState("");
  const [accountDetails, setAccountDetails] = useState("");
  const [branchName, setBranchName] = useState("");
  const [ifscCode, setIfscCode] = useState("");

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadCompany() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/company", {
          headers: getClientAuthHeaders(),
        });
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json?.error || "Failed to load company details");
        }
        if (!active) return;
        setName(json.name || "");
        setState(json.state || "");
        setAddress(json.address || "");
        setPhone(json.phone || "");
        setEmail(json.email || "");
        setPhone2(json.phone2 || "");
        setGstin(json.gstin || "");
        setPurchasePrefix(json.purchasePrefix || "");
        setPurchaseSequence(
          json.purchaseSequence !== undefined ? String(json.purchaseSequence) : ""
        );
        setSalesPrefix(json.salesPrefix || "");
        setSalesSequence(
          json.salesSequence !== undefined ? String(json.salesSequence) : ""
        );
        setIsdCode(json.isdCode || "");
        setLogo(json.logo || "");
        setHeaderContent(json.headerContent || "");
        setTerms(json.terms || "");
        setBankName(json.bank?.name || "");
        setAccountDetails(json.bank?.accountDetails || "");
        setBranchName(json.bank?.branch || "");
        setIfscCode(json.bank?.ifsc || "");
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Failed to load company details"
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    loadCompany();
    return () => {
      active = false;
    };
  }, []);

  function handleLogoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setLogo(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        name: name.trim(),
        state: state.trim(),
        address: address.trim(),
        phone: phone.trim(),
        email: email.trim(),
        phone2: phone2.trim(),
        gstin: gstin.trim(),
        purchasePrefix: purchasePrefix.trim(),
        purchaseSequence: purchaseSequence ? Number(purchaseSequence) : 0,
        salesPrefix: salesPrefix.trim() || "ME",
        salesSequence: salesSequence ? Number(salesSequence) : 0,
        isdCode: isdCode.trim(),
        logo: logo || undefined,
        headerContent: headerContent.trim(),
        terms: terms.trim(),
        bank: {
          name: bankName.trim(),
          accountDetails: accountDetails.trim(),
          branch: branchName.trim(),
          ifsc: ifscCode.trim(),
        },
      };

      const res = await fetch("/api/company", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...getClientAuthHeaders(),
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || "Failed to update company details");
      }
      setToast("Company details updated successfully");
      window.setTimeout(() => setToast(null), 2500);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update company details"
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-[calc(100vh-140px)] bg-white p-6">
      <h1 className="mb-6 text-[26px] font-semibold tracking-tight text-slate-900">
        Company Details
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

      {loading ? (
        <div className="py-10 text-sm text-slate-500">
          Loading company details...
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Company Name & State */}
          <div className="grid grid-cols-12 items-center gap-4">
            <label className="col-span-12 text-[12px] font-medium text-slate-700 md:col-span-2">
              Company Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="COMPANY NAME"
              className="col-span-12 h-9 rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 focus:border-[#5b4ce6] focus:outline-none md:col-span-4"
            />
            <label className="col-span-12 text-[12px] font-medium text-slate-700 md:col-span-2">
              Company State
            </label>
            <input
              type="text"
              value={state}
              onChange={(e) => setState(e.target.value)}
              placeholder="COMPANY STATE"
              className="col-span-12 h-9 rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 focus:border-[#5b4ce6] focus:outline-none md:col-span-4"
            />
          </div>

          {/* Company Address */}
          <div className="grid grid-cols-12 items-start gap-4">
            <label className="col-span-12 pt-2 text-[12px] font-medium text-slate-700 md:col-span-2">
              Company Address
            </label>
            <textarea
              rows={3}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="COMPANY ADDRESS"
              className="col-span-12 rounded border border-slate-200 bg-white px-3 py-2 text-[12px] text-slate-800 focus:border-[#5b4ce6] focus:outline-none md:col-span-10"
            />
          </div>

          {/* Phone No & Email Id */}
          <div className="grid grid-cols-12 items-center gap-4">
            <label className="col-span-12 text-[12px] font-medium text-slate-700 md:col-span-2">
              Phone No
            </label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="PHONE NO"
              className="col-span-12 h-9 rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 focus:border-[#5b4ce6] focus:outline-none md:col-span-4"
            />
            <label className="col-span-12 text-[12px] font-medium text-slate-700 md:col-span-2">
              Email Id
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="EMAIL ID"
              className="col-span-12 h-9 rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 focus:border-[#5b4ce6] focus:outline-none md:col-span-4"
            />
          </div>

          {/* Phone No 2 & GSTIN */}
          <div className="grid grid-cols-12 items-center gap-4">
            <label className="col-span-12 text-[12px] font-medium text-slate-700 md:col-span-2">
              Phone No 2
            </label>
            <input
              type="text"
              value={phone2}
              onChange={(e) => setPhone2(e.target.value)}
              placeholder="PHONE NO 2"
              className="col-span-12 h-9 rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 focus:border-[#5b4ce6] focus:outline-none md:col-span-4"
            />
            <label className="col-span-12 text-[12px] font-medium text-slate-700 md:col-span-2">
              GSTIN
            </label>
            <input
              type="text"
              value={gstin}
              onChange={(e) => setGstin(e.target.value)}
              placeholder="GSTIN"
              className="col-span-12 h-9 rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 focus:border-[#5b4ce6] focus:outline-none md:col-span-4"
            />
          </div>

          {/* Purchase Prefix & Sequence */}
          <div className="grid grid-cols-12 items-center gap-4">
            <label className="col-span-12 text-[12px] font-medium text-slate-700 md:col-span-2">
              Purchase Prefix
            </label>
            <input
              type="text"
              value={purchasePrefix}
              onChange={(e) => setPurchasePrefix(e.target.value)}
              placeholder="PURCHASE PREFIX"
              className="col-span-12 h-9 rounded border border-slate-200 bg-[#edf59e] px-3 text-[12px] text-slate-800 placeholder:text-slate-400 focus:border-[#5b4ce6] focus:outline-none md:col-span-4"
            />
            <label className="col-span-12 text-[12px] font-medium text-slate-700 md:col-span-2">
              Purchase Sequence
            </label>
            <input
              type="number"
              value={purchaseSequence}
              onChange={(e) => setPurchaseSequence(e.target.value)}
              placeholder="PURCHASE SEQUENCE"
              className="col-span-12 h-9 rounded border border-slate-200 bg-[#edf59e] px-3 text-[12px] text-slate-800 focus:border-[#5b4ce6] focus:outline-none md:col-span-4"
            />
          </div>

          {/* Sales Prefix & Sequence */}
          <div className="grid grid-cols-12 items-center gap-4">
            <label className="col-span-12 text-[12px] font-medium text-slate-700 md:col-span-2">
              Sales Prefix
            </label>
            <input
              type="text"
              value={salesPrefix}
              onChange={(e) => setSalesPrefix(e.target.value)}
              placeholder="SALES PREFIX"
              className="col-span-12 h-9 rounded border border-slate-200 bg-[#edf59e] px-3 text-[12px] text-slate-800 focus:border-[#5b4ce6] focus:outline-none md:col-span-4"
            />
            <label className="col-span-12 text-[12px] font-medium text-slate-700 md:col-span-2">
              Sales Sequence
            </label>
            <input
              type="number"
              value={salesSequence}
              onChange={(e) => setSalesSequence(e.target.value)}
              placeholder="SALES SEQUENCE"
              className="col-span-12 h-9 rounded border border-slate-200 bg-[#edf59e] px-3 text-[12px] text-slate-800 focus:border-[#5b4ce6] focus:outline-none md:col-span-4"
            />
          </div>

          {/* ISD Code & Company Logo */}
          <div className="grid grid-cols-12 items-start gap-4">
            <label className="col-span-12 pt-2 text-[12px] font-medium text-slate-700 md:col-span-2">
              ISD Code
            </label>
            <input
              type="text"
              value={isdCode}
              onChange={(e) => setIsdCode(e.target.value)}
              placeholder="ISD CODE"
              className="col-span-12 h-9 rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 focus:border-[#5b4ce6] focus:outline-none md:col-span-4"
            />
            <label className="col-span-12 pt-2 text-[12px] font-medium text-slate-700 md:col-span-2">
              Company Logo
            </label>
            <div className="col-span-12 md:col-span-4">
              <input
                type="file"
                accept="image/*"
                onChange={handleLogoChange}
                className="w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-[12px] text-slate-700"
              />
              {logo && (
                <a
                  href={logo}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-block text-[11px] font-medium text-blue-600 hover:underline"
                >
                  View Current Logo
                </a>
              )}
            </div>
          </div>

          {/* Header Content */}
          <div className="grid grid-cols-12 items-start gap-4">
            <label className="col-span-12 pt-2 text-[12px] font-medium text-slate-700 md:col-span-2">
              Header Content
            </label>
            <textarea
              rows={2}
              value={headerContent}
              onChange={(e) => setHeaderContent(e.target.value)}
              placeholder="HEADER CONTENT"
              className="col-span-12 rounded border border-slate-200 bg-white px-3 py-2 text-[12px] text-slate-800 focus:border-[#5b4ce6] focus:outline-none md:col-span-10"
            />
          </div>

          {/* Terms & Conditions */}
          <div className="grid grid-cols-12 items-start gap-4">
            <label className="col-span-12 pt-2 text-[12px] font-medium text-slate-700 md:col-span-2">
              Terms &amp; Conditions
            </label>
            <textarea
              rows={3}
              value={terms}
              onChange={(e) => setTerms(e.target.value)}
              placeholder="TERMS & CONDITIONS"
              className="col-span-12 rounded border border-slate-200 bg-white px-3 py-2 text-[12px] text-slate-800 focus:border-[#5b4ce6] focus:outline-none md:col-span-10"
            />
          </div>

          {/* Bank Details */}
          <div className="pt-3">
            <h2 className="mb-4 text-lg font-semibold text-slate-900">
              Bank Details
            </h2>

            <div className="space-y-4">
              <div className="grid grid-cols-12 items-center gap-4">
                <label className="col-span-12 text-[12px] font-medium text-slate-700 md:col-span-2">
                  Bank Name
                </label>
                <input
                  type="text"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="BANK NAME"
                  className="col-span-12 h-9 rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 focus:border-[#5b4ce6] focus:outline-none md:col-span-4"
                />
                <label className="col-span-12 text-[12px] font-medium text-slate-700 md:col-span-2">
                  Account Details
                </label>
                <input
                  type="text"
                  value={accountDetails}
                  onChange={(e) => setAccountDetails(e.target.value)}
                  placeholder="ACCOUNT DETAILS"
                  className="col-span-12 h-9 rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 focus:border-[#5b4ce6] focus:outline-none md:col-span-4"
                />
              </div>

              <div className="grid grid-cols-12 items-center gap-4">
                <label className="col-span-12 text-[12px] font-medium text-slate-700 md:col-span-2">
                  Branch Name
                </label>
                <input
                  type="text"
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  placeholder="BRANCH NAME"
                  className="col-span-12 h-9 rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 focus:border-[#5b4ce6] focus:outline-none md:col-span-4"
                />
                <label className="col-span-12 text-[12px] font-medium text-slate-700 md:col-span-2">
                  IFSC Code
                </label>
                <input
                  type="text"
                  value={ifscCode}
                  onChange={(e) => setIfscCode(e.target.value)}
                  placeholder="IFSC CODE"
                  className="col-span-12 h-9 rounded border border-slate-200 bg-white px-3 text-[12px] text-slate-800 focus:border-[#5b4ce6] focus:outline-none md:col-span-4"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="h-9 min-w-[260px] rounded bg-[#5b4ce6] px-6 text-[12.5px] font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-60"
            >
              {submitting ? "Saving..." : "Submit"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

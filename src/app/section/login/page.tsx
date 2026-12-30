"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import BrandLogo from "@/components/BrandLogo";
import {
  clearClientSession,
  getClientToken,
  setClientSession,
  warmUpServer,
} from "@/utils/clientAuth";
import { getDefaultLandingPath, type AuthUser } from "@/utils/permissions";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    const token = getClientToken();
    if (!token) {
      clearClientSession();
      warmUpServer();
      return;
    }

    // Cookie only, no Authorization header: the proxy checks the cookie, so
    // redirecting on the stored token alone could bounce back here forever.
    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error("Session invalid");
        return (await res.json()) as AuthUser;
      })
      .then((user) => {
        if (!active) return;
        setClientSession(token, user);
        window.location.replace(getDefaultLandingPath(user));
      })
      .catch(() => {
        if (active) clearClientSession();
      });

    return () => {
      active = false;
    };
  }, [router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!username.trim() || !password.trim()) {
      setError("Please enter both username and password.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.trim(),
          password,
          rememberMe,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        token?: string;
        user?: AuthUser;
        message?: string;
        error?: string;
      };

      if (!res.ok || !data.token || !data.user) {
        throw new Error(data.message || data.error || "Invalid username or password.");
      }

      setClientSession(data.token, data.user);
      window.location.replace(getDefaultLandingPath(data.user));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid username or password.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#f8fafc] px-4 py-12 text-slate-900">
      {/* Subtle ambient glow + tiled ERP icon watermark pattern */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(circle at 18% 20%, rgba(245, 158, 11, 0.08), transparent 42%), radial-gradient(circle at 82% 80%, rgba(99, 102, 241, 0.08), transparent 45%)",
        }}
      />
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full text-slate-900/[0.045]"
      >
        <defs>
          <pattern
            id="erp-bg-pattern"
            width="240"
            height="240"
            patternUnits="userSpaceOnUse"
          >
            {/* Briefcase */}
            <g transform="translate(24,24) rotate(-8)" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <rect x="2" y="7" width="20" height="14" rx="2" />
              <path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2" />
              <path d="M2 12h20" />
            </g>
            {/* Bar Chart */}
            <g transform="translate(104,28) rotate(6)" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 3v18h18" />
              <rect x="7" y="11" width="3" height="7" />
              <rect x="12" y="7" width="3" height="11" />
              <rect x="17" y="13" width="3" height="5" />
            </g>
            {/* Invoice / Document */}
            <g transform="translate(184,22) rotate(-6)" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <path d="M14 2v6h6" />
              <path d="M8 13h8" />
              <path d="M8 17h5" />
            </g>
            {/* Calculator */}
            <g transform="translate(56,104) rotate(8)" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <rect x="4" y="2" width="16" height="20" rx="2" />
              <line x1="8" y1="6" x2="16" y2="6" />
              <line x1="8" y1="11" x2="8" y2="11" />
              <line x1="12" y1="11" x2="12" y2="11" />
              <line x1="16" y1="11" x2="16" y2="11" />
              <line x1="8" y1="15" x2="8" y2="15" />
              <line x1="12" y1="15" x2="12" y2="15" />
              <line x1="16" y1="15" x2="16" y2="15" />
            </g>
            {/* Pie Chart */}
            <g transform="translate(144,108) rotate(-10)" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21.21 15.89A10 10 0 1 1 8 2.83" />
              <path d="M22 12A10 10 0 0 0 12 2v10z" />
            </g>
            {/* Currency / Ledger */}
            <g transform="translate(26,184) rotate(5)" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <rect x="2" y="6" width="20" height="12" rx="2" />
              <circle cx="12" cy="12" r="2.5" />
              <path d="M6 12h.01M18 12h.01" />
            </g>
            {/* Laptop / Portal */}
            <g transform="translate(116,182) rotate(-5)" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="4" width="18" height="12" rx="2" />
              <path d="M2 20h20" />
            </g>
            {/* Layers / Glass Stack */}
            <g transform="translate(190,180) rotate(9)" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="12 2 2 7 12 12 22 7 12 2" />
              <polyline points="2 12 12 17 22 12" />
              <polyline points="2 17 12 22 22 17" />
            </g>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#erp-bg-pattern)" />
      </svg>

      <div className="relative z-10 w-full max-w-md overflow-hidden rounded-lg border border-slate-200/90 bg-white/95 shadow-xl shadow-slate-900/5 backdrop-blur-sm">
        <div className="h-1 w-full bg-gradient-to-r from-amber-500 to-red-600" />
        <div className="p-8">
        {/* Header / Brand */}
        <div className="mb-7 flex flex-col items-center text-center">
          <BrandLogo size="lg" />
          <h1 className="mt-4 text-xl font-bold tracking-tight text-slate-900">
            Modern Enterprise Group
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Sign in with your account credentials
          </p>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="mb-5 rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="username"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
            >
              Username
            </label>
            <input
              id="username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Enter your username"
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                data-no-uppercase="true"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-16 pl-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute top-1/2 right-3 -translate-y-1/2 text-xs font-medium text-slate-500 hover:text-slate-800"
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
              />
              Keep me signed in (7 days)
            </label>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn-add mt-2 h-10 w-full text-sm"
          >
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>
        </div>
      </div>
    </div>
  );
}

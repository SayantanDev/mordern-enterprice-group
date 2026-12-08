"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import BrandLogo from "@/components/BrandLogo";
import { DEMO_USER } from "@/data/dashboardDemo";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("admin123");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const existing = localStorage.getItem("meg_demo_user");
    if (existing) {
      document.cookie = "meg_demo_auth=1; path=/; max-age=86400; SameSite=Lax";
      router.replace("/section/dashboard");
    }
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
      // TODO: Replace this demo login with your backend API call:
      // const res = await fetch("/api/auth/login", {
      //   method: "POST",
      //   headers: { "Content-Type": "application/json" },
      //   body: JSON.stringify({ username, password }),
      // });
      // const data = await res.json();
      // if (!res.ok) throw new Error(data.error || "Login failed");
      // localStorage.setItem("meg_demo_token", data.token);
      // localStorage.setItem("meg_demo_user", JSON.stringify(data.user));

      await new Promise((resolve) => setTimeout(resolve, 350));

      const demoSessionUser = {
        ...DEMO_USER,
        username: username.trim(),
        fullName: username.trim().toUpperCase(),
        rememberMe,
      };

      localStorage.setItem("meg_demo_user", JSON.stringify(demoSessionUser));
      localStorage.setItem("meg_demo_token", "demo-jwt-token");
      document.cookie = "meg_demo_auth=1; path=/; max-age=86400; SameSite=Lax";
      router.push("/section/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid username or password.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#f4f6f9] px-4 py-12 text-slate-900">
      <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-8 shadow-sm">
        {/* Header / Brand */}
        <div className="mb-7 flex flex-col items-center text-center">
          <BrandLogo size="lg" />
          <h1 className="mt-4 text-xl font-bold tracking-tight text-slate-900">
            Modern Enterprise Group
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Sign in to access your business dashboard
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
              className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#6d3bd6] focus:ring-2 focus:ring-[#6d3bd6]/20 focus:outline-none"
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
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-md border border-slate-300 bg-white py-2.5 pr-16 pl-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#6d3bd6] focus:ring-2 focus:ring-[#6d3bd6]/20 focus:outline-none"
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
                className="h-3.5 w-3.5 rounded border-slate-300 text-[#6d3bd6] focus:ring-[#6d3bd6]"
              />
              Remember me
            </label>
            <span className="text-xs text-slate-400">Demo mode enabled</span>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-2 flex w-full items-center justify-center rounded-md bg-[#6d3bd6] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#5c2ec2] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>

        {/* Demo Hint */}
        <div className="mt-6 rounded-md border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-center text-xs text-slate-500">
          Demo credentials pre-filled (<code className="font-semibold text-slate-700">admin</code> /{" "}
          <code className="font-semibold text-slate-700">admin123</code>). Click{" "}
          <span className="font-semibold text-[#6d3bd6]">Sign In</span> to continue.
        </div>
      </div>
    </div>
  );
}

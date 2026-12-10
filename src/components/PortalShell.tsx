"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import Navbar from "./Navbar";
import ModuleSidebar from "./ModuleSidebar";
import Footer from "./Footer";
import { AuthContext } from "./AuthContext";
import {
  getClientAuthHeaders,
  getClientToken,
  logoutClient,
  setClientSession,
} from "@/utils/clientAuth";
import {
  canAccessPath,
  getDefaultLandingPath,
  getPathPermissionRule,
  type AuthUser,
} from "@/utils/permissions";

export default function PortalShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const logout = useCallback(async () => {
    setUser(null);
    await logoutClient();
    router.replace("/section/login");
  }, [router]);

  const refreshUser = useCallback(async () => {
    const token = getClientToken();
    try {
      const res = await fetch("/api/auth/me", {
        headers: getClientAuthHeaders(),
        cache: "no-store",
      });
      if (!res.ok) {
        await logout();
        return;
      }
      const freshUser = (await res.json()) as AuthUser;
      setUser(freshUser);
      if (token) {
        setClientSession(token, freshUser);
      }
    } catch {
      await logout();
    } finally {
      setLoading(false);
    }
  }, [logout]);

  useEffect(() => {
    let active = true;
    (async () => {
      const token = getClientToken();
      try {
        const res = await fetch("/api/auth/me", {
          headers: getClientAuthHeaders(),
          cache: "no-store",
        });
        if (!active) return;
        if (!res.ok) {
          await logout();
          return;
        }
        const freshUser = (await res.json()) as AuthUser;
        if (!active) return;
        setUser(freshUser);
        if (token) {
          setClientSession(token, freshUser);
        }
      } catch {
        if (active) await logout();
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [logout]);

  useEffect(() => {
    function handleUppercaseInput(e: Event) {
      const target = e.target;
      if (
        !(
          target instanceof HTMLInputElement ||
          target instanceof HTMLTextAreaElement
        )
      ) {
        return;
      }
      if (target instanceof HTMLInputElement) {
        const t = (target.type || "text").toLowerCase();
        if (t !== "text" && t !== "search") return;
      }
      if (target.dataset.noUppercase === "true") return;

      const upper = target.value.toUpperCase();
      if (target.value !== upper) {
        const start = target.selectionStart;
        const end = target.selectionEnd;
        target.value = upper;
        if (start !== null && end !== null) {
          try {
            target.setSelectionRange(start, end);
          } catch {
            // ignore if element does not support selectionRange
          }
        }
      }
    }

    document.addEventListener("input", handleUppercaseInput, true);
    return () => {
      document.removeEventListener("input", handleUppercaseInput, true);
    };
  }, []);

  const isDashboard = pathname === "/section/dashboard";
  const isAllowed = user ? canAccessPath(user, pathname) : false;
  const showAccessDenied = Boolean(user && !isAllowed);
  const showContent = !showAccessDenied && (loading || Boolean(user));
  const rule = getPathPermissionRule(pathname);
  const fallbackHref = getDefaultLandingPath(user);

  return (
    <AuthContext.Provider value={{ user, loading, refreshUser, logout }}>
      <div
        className={`flex min-h-screen flex-col text-slate-800 ${
          isDashboard ? "bg-[#f8f9fc]" : "bg-white"
        }`}
      >
        <Navbar userName={user?.fullName || user?.username || "USER"} />

        <div className="flex w-full flex-1 flex-col md:flex-row">
          <ModuleSidebar />

          <main className="flex-1 overflow-x-auto">
            {showAccessDenied && user ? (
              <div className="mx-auto my-12 max-w-lg rounded-lg border border-red-200 bg-red-50/70 p-6 text-center shadow-xs">
                <p className="text-xs font-bold uppercase tracking-wider text-red-600">
                  403 — Access Denied
                </p>
                <h1 className="mt-1.5 text-lg font-bold text-slate-900">
                  You do not have permission to view this page
                </h1>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">
                  Signed in as{" "}
                  <strong className="text-slate-800">{user.fullName}</strong> (
                  <code className="rounded bg-white px-1.5 py-0.5 font-semibold text-slate-700">
                    {user.role}
                  </code>
                  ).
                  {rule.adminOnly
                    ? " This section requires the ADMIN role."
                    : rule.areas?.length
                      ? ` Required access: ${rule.areas.join(" or ")}.`
                      : ""}
                </p>
                <div className="mt-5 flex items-center justify-center gap-3">
                  <Link
                    href={fallbackHref}
                    className="btn-add"
                  >
                    Go to Allowed Section
                  </Link>
                  <button
                    type="button"
                    onClick={logout}
                    className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Sign Out
                  </button>
                </div>
              </div>
            ) : showContent ? (
              children
            ) : null}
          </main>
        </div>

        <Footer />
      </div>
    </AuthContext.Provider>
  );
}

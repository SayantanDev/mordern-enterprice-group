"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import BrandLogo from "./BrandLogo";
import { useAuth } from "./AuthContext";
import { getClientAuthHeaders } from "@/utils/clientAuth";
import { canAccessPath, getDefaultLandingPath } from "@/utils/permissions";
import { MODULE_SIDEBARS, type SidebarGroup } from "@/data/navigation";

interface NavMenu {
  key: string;
  label: string;
  href?: string;
  groups?: SidebarGroup[];
  alignRight?: boolean;
  icon: React.ReactNode;
}

const NAV_MENUS: NavMenu[] = [
  {
    key: "dashboard",
    label: "Dashboard",
    href: "/section/dashboard",
    icon: (
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 13.5V19a1 1 0 001 1h16a1 1 0 001-1v-5.5M3 13.5l4-5 5 4 5-6 4 7" />
      </svg>
    ),
  },
  {
    key: "sales",
    label: "Sales",
    groups: MODULE_SIDEBARS.sales,
    icon: (
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
      </svg>
    ),
  },
  {
    key: "purchase",
    label: "Purchase",
    groups: MODULE_SIDEBARS.purchase,
    icon: (
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
      </svg>
    ),
  },
  {
    key: "expenses",
    label: "Expenses",
    href: "/section/expenses/list-expense",
    icon: (
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
      </svg>
    ),
  },
  {
    key: "reports",
    label: "Reports",
    groups: MODULE_SIDEBARS.reports,
    icon: (
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
      </svg>
    ),
  },
  {
    key: "items",
    label: "ITEMS",
    groups: MODULE_SIDEBARS.items,
    alignRight: true,
    icon: (
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 10h16M4 14h16M4 18h16" />
      </svg>
    ),
  },
  {
    key: "master",
    label: "Master Entry",
    groups: MODULE_SIDEBARS.master,
    alignRight: true,
    icon: (
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
      </svg>
    ),
  },
];

interface NavbarProps {
  userName?: string;
  showSidebarToggle?: boolean;
  sidebarOpen?: boolean;
  onToggleSidebar?: () => void;
}

export default function Navbar({
  userName,
  showSidebarToggle = false,
  sidebarOpen = true,
  onToggleSidebar,
}: NavbarProps) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwMessage, setPwMessage] = useState<string | null>(null);
  const [pwSaving, setPwSaving] = useState(false);
  const navRef = useRef<HTMLElement>(null);

  const visibleMenus = useMemo(() => {
    if (!user) return [];
    return NAV_MENUS.reduce<NavMenu[]>((acc, menu) => {
      if (menu.href && !menu.groups) {
        if (canAccessPath(user, menu.href)) acc.push(menu);
        return acc;
      }
      if (menu.groups) {
        const allowedGroups = menu.groups
          .map((group) => ({
            ...group,
            items: group.items.filter((sub) => canAccessPath(user, sub.href)),
          }))
          .filter((group) => group.items.length > 0);
        if (allowedGroups.length > 0) {
          acc.push({ ...menu, groups: allowedGroups });
        }
      }
      return acc;
    }, []);
  }, [user]);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
        setProfileOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  function closePwModal() {
    setPwOpen(false);
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setShowCurrentPw(false);
    setShowNewPw(false);
    setShowConfirmPw(false);
    setPwError(null);
    setPwMessage(null);
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwError(null);
    setPwMessage(null);
    if (!currentPassword) {
      setPwError("Please enter your current password.");
      return;
    }
    if (newPassword.length < 6) {
      setPwError("New password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError("New password and confirm password do not match.");
      return;
    }
    setPwSaving(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getClientAuthHeaders(),
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        message?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || json.message || "Failed to change password");
      setPwMessage("Password updated successfully.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setTimeout(() => {
        closePwModal();
      }, 1200);
    } catch (err) {
      setPwError(err instanceof Error ? err.message : "Failed to change password");
    } finally {
      setPwSaving(false);
    }
  }

  const displayName = userName || user?.fullName || user?.username || "USER";
  const homeHref = getDefaultLandingPath(user);

  return (
    <header
      ref={navRef}
      className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 shadow-[0_1px_3px_rgba(15,23,42,0.04)] backdrop-blur-md"
    >
      <div className="flex h-15 w-full items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Left Logo + Sidebar Toggle */}
        <div className="flex items-center gap-2.5">
          <Link href={homeHref} className="flex items-center gap-2.5 transition-opacity hover:opacity-90">
            <BrandLogo size="md" />
          </Link>
          {showSidebarToggle && onToggleSidebar && (
            <button
              type="button"
              onClick={onToggleSidebar}
              title={sidebarOpen ? "Hide sidebar" : "Show sidebar"}
              aria-label={sidebarOpen ? "Hide sidebar" : "Show sidebar"}
              aria-pressed={sidebarOpen}
              className={`inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border transition-all duration-150 ${
                sidebarOpen
                  ? "border-amber-300/80 bg-amber-50/80 text-amber-800 shadow-2xs hover:bg-amber-100/80"
                  : "border-slate-200/90 bg-slate-50/70 text-slate-600 hover:border-amber-300/70 hover:bg-white hover:text-amber-800"
              }`}
            >
              <svg
                className="h-4 w-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <rect x="3" y="4" width="18" height="16" rx="2.5" />
                <path strokeLinecap="round" d="M9 4v16" />
                {sidebarOpen ? (
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16 10l-2 2 2 2" />
                ) : (
                  <path strokeLinecap="round" strokeLinejoin="round" d="M14 10l2 2-2 2" />
                )}
              </svg>
            </button>
          )}
        </div>

        {/* Center Navigation (Desktop) */}
        <nav className="hidden h-full items-center gap-1.5 lg:flex">
          {visibleMenus.map((menu) => {
            const isActive =
              pathname === `/section/${menu.key}` ||
              pathname.startsWith(`/section/${menu.key}/`);
            const isOpen = openMenu === menu.key;

            const navBtnClass = isActive
              ? "bg-gradient-to-r from-amber-500/14 via-amber-400/10 to-red-500/10 text-amber-950 font-bold ring-1 ring-amber-500/35 shadow-[0_1px_2px_rgba(217,119,6,0.1)]"
              : isOpen
                ? "bg-slate-100/90 text-slate-900 font-semibold"
                : "text-slate-700 font-semibold hover:bg-slate-100/75 hover:text-slate-900";

            if (menu.href && !menu.groups) {
              return (
                <Link
                  key={menu.key}
                  href={menu.href}
                  className={`relative flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] tracking-[-0.01em] transition-all duration-150 ${navBtnClass}`}
                >
                  <span className={isActive ? "text-amber-600" : "text-slate-400"}>
                    {menu.icon}
                  </span>
                  <span>{menu.label}</span>
                  {isActive && (
                    <span className="absolute right-3 -bottom-[11px] left-3 h-[2.5px] rounded-full bg-gradient-to-r from-amber-500 via-orange-500 to-red-500" />
                  )}
                </Link>
              );
            }

            const hasMultiGroups = (menu.groups?.length ?? 0) > 2;

            return (
              <div key={menu.key} className="relative flex h-full items-center">
                <button
                  type="button"
                  onClick={() => setOpenMenu(isOpen ? null : menu.key)}
                  className={`relative flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] tracking-[-0.01em] transition-all duration-150 ${navBtnClass}`}
                >
                  <span className={isActive ? "text-amber-600" : "text-slate-400"}>
                    {menu.icon}
                  </span>
                  <span>{menu.label}</span>
                  <svg
                    className={`h-3.5 w-3.5 transition-transform duration-150 ${
                      isActive ? "text-amber-600" : "text-slate-400"
                    } ${isOpen ? "rotate-180" : ""}`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                  {isActive && (
                    <span className="absolute right-3 -bottom-[11px] left-3 h-[2.5px] rounded-full bg-gradient-to-r from-amber-500 via-orange-500 to-red-500" />
                  )}
                </button>

                {isOpen && menu.groups && (
                  <div
                    className={`absolute top-[calc(100%-4px)] max-h-[75vh] overflow-y-auto rounded-xl border border-slate-200/90 bg-white/95 p-2 shadow-xl shadow-slate-900/10 backdrop-blur-md ${
                      menu.alignRight ? "right-0" : "left-0"
                    } ${hasMultiGroups ? "grid w-[460px] grid-cols-2 gap-3 p-3" : "w-64 space-y-2"}`}
                  >
                    {menu.groups.map((group) => (
                      <div key={group.heading} className="space-y-0.5">
                        <div className="px-2.5 pt-1 pb-1 text-[10px] font-extrabold uppercase tracking-[0.08em] text-slate-400">
                          {group.heading}
                        </div>
                        {group.items.map((sub) => {
                          const subActive = pathname === sub.href;
                          return (
                            <Link
                              key={sub.href}
                              href={sub.href}
                              onClick={() => setOpenMenu(null)}
                              className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[12.5px] transition-colors ${
                                subActive
                                  ? "bg-gradient-to-r from-amber-500/14 to-red-500/8 font-bold text-amber-950"
                                  : "font-semibold text-slate-700 hover:bg-slate-100/80 hover:text-slate-900"
                              }`}
                            >
                              <span className="flex items-center gap-2">
                                <span
                                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                    subActive
                                      ? "bg-gradient-to-r from-amber-500 to-red-500"
                                      : "bg-slate-300"
                                  }`}
                                />
                                <span>{sub.label}</span>
                              </span>
                            </Link>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Right User Profile */}
        <div className="flex items-center gap-3">
          <div className="relative">
            <button
              type="button"
              onClick={() => setProfileOpen((prev) => !prev)}
              className="flex cursor-pointer items-center gap-2 rounded-full border border-slate-200/80 bg-slate-50/70 py-1 pr-2.5 pl-1 transition-all hover:border-slate-300 hover:bg-white hover:shadow-xs"
            >
              <div className="relative">
                <BrandLogo size="sm" rounded />
                <span className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500" />
              </div>
              <span className="hidden text-xs font-bold tracking-wide text-slate-800 sm:inline">
                {displayName}
              </span>
              {user?.role && (
                <span className="hidden rounded-md border border-amber-400/40 bg-neutral-900 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-300 md:inline">
                  {user.role}
                </span>
              )}
              <svg
                className="h-3.5 w-3.5 text-slate-400"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
              </svg>
            </button>

            {profileOpen && (
              <div className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200/90 bg-white/95 p-1.5 shadow-xl shadow-slate-900/10 backdrop-blur-md">
                <div className="mb-1 border-b border-slate-100 px-3 py-2">
                  <p className="text-xs font-bold text-slate-900">{displayName}</p>
                  <p className="mt-0.5 text-[11px] font-medium text-slate-500">
                    @{user?.username || "-"} · {user?.role || "-"}
                    {user?.employeeType ? ` · ${user.employeeType} EMPLOYEE` : ""}
                  </p>
                </div>
                <Link
                  href="/section/support/tickets"
                  onClick={() => setProfileOpen(false)}
                  className="block w-full rounded-lg px-3 py-2 text-left text-[12.5px] font-semibold text-slate-700 transition-colors hover:bg-slate-100/80"
                >
                  Support Tickets
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    setPwOpen(true);
                  }}
                  className="block w-full rounded-lg px-3 py-2 text-left text-[12.5px] font-semibold text-slate-700 transition-colors hover:bg-slate-100/80"
                >
                  Change Password
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    void logout();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[12.5px] font-semibold text-red-600 transition-colors hover:bg-red-50"
                >
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                  </svg>
                  Logout
                </button>
              </div>
            )}
          </div>

          {/* Mobile Menu Button */}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex items-center justify-center rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            aria-label="Toggle navigation"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              {mobileOpen ? (
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              )}
            </svg>
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Drawer */}
      {mobileOpen && (
        <div className="max-h-[75vh] overflow-y-auto border-t border-slate-200 bg-white px-4 py-3 lg:hidden">
          <div className="flex flex-col gap-2">
            {visibleMenus.map((menu) => {
              const isActive =
                pathname === `/section/${menu.key}` ||
                pathname.startsWith(`/section/${menu.key}/`);
              const defaultHref =
                menu.href || menu.groups?.[0]?.items?.[0]?.href || homeHref;

              if (!menu.groups?.length) {
                return (
                  <Link
                    key={menu.key}
                    href={defaultHref}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                      isActive
                        ? "bg-gradient-to-r from-amber-500/14 to-red-500/8 font-bold text-amber-950 ring-1 ring-amber-500/30"
                        : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <span className={isActive ? "text-amber-600" : "text-slate-400"}>
                      {menu.icon}
                    </span>
                    <span>{menu.label}</span>
                  </Link>
                );
              }

              return (
                <div key={menu.key} className="rounded-xl border border-slate-100 bg-slate-50/50 p-2">
                  <div className="mb-1 flex items-center gap-2 px-2 py-1 text-xs font-extrabold uppercase tracking-wider text-slate-700">
                    <span className={isActive ? "text-amber-600" : "text-slate-400"}>
                      {menu.icon}
                    </span>
                    <span>{menu.label}</span>
                  </div>
                  <div className="space-y-2 pl-2">
                    {menu.groups.map((group) => (
                      <div key={group.heading} className="space-y-0.5">
                        <div className="px-2 pt-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          {group.heading}
                        </div>
                        {group.items.map((sub) => {
                          const subActive = pathname === sub.href;
                          return (
                            <Link
                              key={sub.href}
                              href={sub.href}
                              onClick={() => setMobileOpen(false)}
                              className={`block rounded-lg px-2.5 py-1.5 text-[12.5px] transition-colors ${
                                subActive
                                  ? "bg-gradient-to-r from-amber-500/14 to-red-500/8 font-bold text-amber-950"
                                  : "font-semibold text-slate-700 hover:bg-white"
                              }`}
                            >
                              {sub.label}
                            </Link>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
            <div className="mt-1 flex items-center gap-2 border-t border-slate-100 pt-2">
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  setPwOpen(true);
                }}
                className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-center text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Change Password
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  void logout();
                }}
                className="flex-1 rounded-lg bg-red-50 px-3 py-2 text-center text-xs font-semibold text-red-600 hover:bg-red-100"
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Change Password Modal */}
      {pwOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            onClick={closePwModal}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[1px]"
          >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="change-pw-title"
            className="w-full max-w-md rounded-none border border-slate-200 bg-white shadow-2xl"
          >
            {/* Top accent bar */}
            <div className="h-1 w-full bg-gradient-to-r from-amber-500 to-red-600" />

            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded bg-slate-900 text-amber-400">
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                  </svg>
                </div>
                <div>
                  <h2 id="change-pw-title" className="text-base font-bold text-slate-900">
                    Change Password
                  </h2>
                  <p className="text-[11.5px] font-medium text-slate-500">
                    @{user?.username || "-"} · {user?.role || "USER"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closePwModal}
                aria-label="Close modal"
                className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleChangePassword} className="px-6 py-5">
              {pwError && (
                <div className="mb-4 rounded border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                  {pwError}
                </div>
              )}
              {pwMessage && (
                <div className="mb-4 rounded border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700">
                  {pwMessage}
                </div>
              )}

              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-slate-600">
                    Current Password <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showCurrentPw ? "text" : "password"}
                      data-no-uppercase="true"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Enter current password"
                      autoComplete="current-password"
                      className="h-10 w-full rounded border border-slate-200 bg-white py-2 pr-14 pl-3 text-[13px] text-slate-800 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/15"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrentPw((p) => !p)}
                      className="absolute top-1/2 right-3 -translate-y-1/2 text-[11px] font-semibold text-slate-500 hover:text-slate-800"
                    >
                      {showCurrentPw ? "Hide" : "Show"}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-slate-600">
                    New Password <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showNewPw ? "text" : "password"}
                      data-no-uppercase="true"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      autoComplete="new-password"
                      className="h-10 w-full rounded border border-slate-200 bg-white py-2 pr-14 pl-3 text-[13px] text-slate-800 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/15"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPw((p) => !p)}
                      className="absolute top-1/2 right-3 -translate-y-1/2 text-[11px] font-semibold text-slate-500 hover:text-slate-800"
                    >
                      {showNewPw ? "Hide" : "Show"}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-slate-600">
                    Confirm New Password <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirmPw ? "text" : "password"}
                      data-no-uppercase="true"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      autoComplete="new-password"
                      className={`h-10 w-full rounded border bg-white py-2 pr-14 pl-3 text-[13px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                        confirmPassword && confirmPassword !== newPassword
                          ? "border-red-300 focus:border-red-500 focus:ring-red-500/15"
                          : "border-slate-200 focus:border-amber-500 focus:ring-amber-500/15"
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPw((p) => !p)}
                      className="absolute top-1/2 right-3 -translate-y-1/2 text-[11px] font-semibold text-slate-500 hover:text-slate-800"
                    >
                      {showConfirmPw ? "Hide" : "Show"}
                    </button>
                  </div>
                </div>
              </div>

              <div className="mt-6 flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={closePwModal}
                  className="h-9 rounded border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={pwSaving}
                  className="btn-add h-9 px-5"
                >
                  {pwSaving ? "Updating..." : "Update Password"}
                </button>
              </div>
            </form>
          </div>
        </div>,
          document.body
        )}
    </header>
  );
}

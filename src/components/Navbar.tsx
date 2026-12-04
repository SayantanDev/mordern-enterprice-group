"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import BrandLogo from "./BrandLogo";

interface NavDropdownItem {
  label: string;
  href: string;
}

interface NavMenu {
  key: string;
  label: string;
  href?: string;
  items?: NavDropdownItem[];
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
    icon: (
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
      </svg>
    ),
    items: [
      { label: "Sales Invoice List", href: "/section/sales/invoices" },
      { label: "Payment In", href: "/section/sales/payments" },
      { label: "Sales Return", href: "/section/sales/returns" },
      { label: "Add Quotation", href: "/section/sales/quotations" },
      { label: "Quotation/Estimate", href: "/section/sales/quotations-list" },
      { label: "Customer", href: "/section/sales/customers" },

    ],
  },
  {
    key: "purchase",
    label: "Purchase",
    icon: (
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
      </svg>
    ),
    items: [
      { label: "Add Invoice", href: "/section/purchase/invoices" },
      { label: "Payments Out", href: "/section/purchase/payments" },
      { label: "Purchase Return", href: "/section/purchase/returns" },
      { label: "List Invoices", href: "/section/purchase/list-invoices" },
      { label: "Add Supplier", href: "/section/purchase/supplier-entry" },
      { label: "Supplier List", href: "/section/purchase/supplier-list" },

    ],
  },
  {
    key: "expenses",
    label: "Expenses",
    icon: (
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
      </svg>
    ),
    items: [
      { label: "Add Expense", href: "/section/expenses/add-expense" },
      { label: "List Expenses", href: "/section/expenses/list-expenses" },
    ],
  },
  {
    key: "reports",
    label: "Reports",
    icon: (
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
      </svg>
    ),
    items: [
      { label: "Collection by Employee", href: "/section/reports/collection-by-employee" },
      { label: "Profit & Loss", href: "/section/reports/profit-loss" },
      { label: "Item Stock", href: "/section/reports/item-stock" },
      { label: "Expense Report", href: "/section/reports/expense" },
      { label: "Item Status Report", href: "/section/reports/item-status-report" },
      { label: "Item-wise Sales", href: "/section/reports/itemwise-sales" },
      { label: "Referred By Report", href: "/section/reports/referred-by-report" },
    ],
  },
  {
    key: "items",
    label: "ITEMS",
    icon: (
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 10h16M4 14h16M4 18h16" />
      </svg>
    ),
    items: [
      { label: "Add Items", href: "/section/items/add-item" },
      { label: "List Items", href: "/section/items/list-items" },
      
    ],
  },
  {
    key: "master",
    label: "Master Entry",
    icon: (
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
      </svg>
    ),
    items: [
      { label: "Master Records", href: "/section/master/item-catagory" },
      { label: "User Management", href: "/section/master/user" },
     
    ],
  },
];

interface NavbarProps {
  userName?: string;
}

export default function Navbar({ userName = "ADMIN" }: NavbarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const navRef = useRef<HTMLElement>(null);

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

  function handleLogout() {
    localStorage.removeItem("meg_demo_user");
    localStorage.removeItem("meg_demo_token");
    document.cookie = "meg_demo_auth=; path=/; max-age=0";
    router.push("/section/login");
  }

  return (
    <header
      ref={navRef}
      className="sticky top-0 z-30 border-b border-slate-200 bg-white"
    >
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Left Logo */}
        <Link href="/section/dashboard" className="flex items-center gap-2.5">
          <BrandLogo size="md" />
        </Link>

        {/* Center Navigation (Desktop) */}
        <nav className="hidden h-full items-center gap-1 lg:flex">
          {NAV_MENUS.map((menu) => {
            const isActive =
              pathname === `/section/${menu.key}` ||
              pathname.startsWith(`/section/${menu.key}/`);
            const isOpen = openMenu === menu.key;

            if (menu.href && !menu.items) {
              return (
                <Link
                  key={menu.key}
                  href={menu.href}
                  className={`relative flex h-full items-center gap-1.5 px-3 text-[13px] font-medium transition-colors ${
                    isActive
                      ? "text-[#6d3bd6]"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {menu.icon}
                  <span>{menu.label}</span>
                  {isActive && (
                    <span className="absolute right-2 bottom-0 left-2 h-0.5 rounded-full bg-[#6d3bd6]" />
                  )}
                </Link>
              );
            }

            return (
              <div key={menu.key} className="relative h-full">
                <button
                  type="button"
                  onClick={() => setOpenMenu(isOpen ? null : menu.key)}
                  className={`relative flex h-full items-center gap-1.5 px-3 text-[13px] font-medium transition-colors ${
                    isActive
                      ? "text-[#6d3bd6]"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {menu.icon}
                  <span>{menu.label}</span>
                  <svg
                    className={`h-3.5 w-3.5 transition-transform ${
                      isActive ? "text-[#6d3bd6]" : "text-slate-400"
                    } ${isOpen ? "rotate-180" : ""}`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                  {isActive && (
                    <span className="absolute right-2 bottom-0 left-2 h-0.5 rounded-full bg-[#6d3bd6]" />
                  )}
                </button>

                {isOpen && menu.items && (
                  <div className="absolute top-full left-0 mt-0.5 w-52 rounded-md border border-slate-200 bg-white py-1.5 shadow-lg">
                    {menu.items.map((sub) => (
                      <Link
                        key={sub.label}
                        href={sub.href}
                        onClick={() => setOpenMenu(null)}
                        className="block px-4 py-2 text-[13px] text-slate-700 hover:bg-slate-50 hover:text-[#6d3bd6]"
                      >
                        {sub.label}
                      </Link>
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
              className="flex items-center gap-2 rounded-full py-1 pr-2 pl-1 transition-colors hover:bg-slate-100"
            >
              <div className="relative">
                <BrandLogo size="sm" rounded />
                <span className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500" />
              </div>
              <span className="hidden text-xs font-semibold tracking-wide text-slate-700 sm:inline">
                {userName}
              </span>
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
              <div className="absolute right-0 mt-1.5 w-48 rounded-md border border-slate-200 bg-white py-1.5 shadow-lg">
                <div className="border-b border-slate-100 px-4 py-2">
                  <p className="text-xs font-semibold text-slate-900">{userName}</p>
                  <p className="text-[11px] text-slate-500">Demo Session</p>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center gap-2 px-4 py-2 text-left text-[13px] font-medium text-red-600 hover:bg-red-50"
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
            className="inline-flex items-center justify-center rounded-md p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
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
        <div className="border-t border-slate-200 bg-white px-4 py-3 lg:hidden">
          <div className="flex flex-col gap-1">
            {NAV_MENUS.map((menu) => {
              const isActive =
                pathname === `/section/${menu.key}` ||
                pathname.startsWith(`/section/${menu.key}/`);
              const defaultHref = menu.href || menu.items?.[0]?.href || "/section/dashboard";
              return (
                <Link
                  key={menu.key}
                  href={defaultHref}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium ${
                    isActive
                      ? "bg-[#6d3bd6]/10 text-[#6d3bd6]"
                      : "text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {menu.icon}
                  <span>{menu.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </header>
  );
}

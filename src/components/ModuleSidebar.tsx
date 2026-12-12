"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MODULE_SIDEBARS } from "@/data/navigation";
import { useAuth } from "./AuthContext";
import { canAccessPath } from "@/utils/permissions";

interface ModuleSidebarProps {
  open?: boolean;
  onToggle?: () => void;
}

export default function ModuleSidebar({
  open = true,
  onToggle,
}: ModuleSidebarProps) {
  const pathname = usePathname();
  const { user } = useAuth();
  // URLs are /section/<module>/...
  const moduleKey = pathname.split("/")[2] || "";
  const groups = MODULE_SIDEBARS[moduleKey];

  if (!groups || !user) {
    return null;
  }

  const visibleGroups = groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => canAccessPath(user, item.href)),
    }))
    .filter((group) => group.items.length > 0);

  if (visibleGroups.length === 0) {
    return null;
  }

  if (!open) {
    return (
      <>
        {/* Collapsed Desktop Edge Rail */}
        <aside className="relative hidden shrink-0 border-r border-slate-200/80 bg-slate-50/50 md:flex md:w-3">
          <button
            type="button"
            onClick={onToggle}
            title="Show Sidebar"
            aria-label="Show Sidebar"
            className="absolute top-5 -right-3 z-20 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border border-amber-300/90 bg-white text-amber-700 shadow-sm transition-all hover:scale-105 hover:border-amber-500 hover:bg-gradient-to-r hover:from-amber-500 hover:to-red-500 hover:text-white"
          >
            <svg
              className="h-3.5 w-3.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.5}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </aside>

        {/* Collapsed Mobile Bar */}
        <div className="flex items-center justify-between border-b border-slate-200/80 bg-slate-50/60 px-4 py-2 md:hidden">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
            {moduleKey} Menu
          </span>
          <button
            type="button"
            onClick={onToggle}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-amber-300/80 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-800 shadow-2xs hover:bg-amber-50"
          >
            <span>Show Menu</span>
            <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
          </button>
        </div>
      </>
    );
  }

  return (
    <aside className="relative w-full shrink-0 border-b border-slate-200/80 bg-gradient-to-b from-slate-50/60 to-white px-4 py-5 transition-all duration-200 md:w-60 md:border-r md:border-b-0">
      {/* Mini Collapse Header */}
      <div className="mb-4 flex items-center justify-between border-b border-slate-200/70 px-1.5 pb-2.5">
        <span className="text-[10.5px] font-extrabold uppercase tracking-[0.1em] text-amber-700/90">
          {moduleKey} Menu
        </span>
        {onToggle && (
          <button
            type="button"
            onClick={onToggle}
            title="Hide Sidebar"
            aria-label="Hide Sidebar"
            className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-md border border-slate-200/90 bg-white px-2 text-[10.5px] font-bold text-slate-600 shadow-2xs transition-all hover:border-amber-400/70 hover:bg-amber-50/70 hover:text-amber-900"
          >
            <svg
              className="h-3 w-3"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.4}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
            <span>Hide</span>
          </button>
        )}
      </div>

      <div className="space-y-6">
        {visibleGroups.map((group) => (
          <div key={group.heading}>
            <h3 className="mb-2 px-2.5 text-[11px] font-extrabold uppercase tracking-[0.08em] text-slate-500">
              {group.heading}
            </h3>
            <ul className="space-y-1">
              {group.items.map((item) => {
                const isActive = pathname === item.href;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={`group flex items-center justify-between rounded-lg px-3 py-2 text-[12.5px] transition-all duration-150 ${
                        isActive
                          ? "bg-gradient-to-r from-amber-500/14 via-amber-400/8 to-red-500/8 font-bold text-amber-950 ring-1 ring-amber-500/30 shadow-[0_1px_2px_rgba(217,119,6,0.08)]"
                          : "font-semibold text-slate-600 hover:bg-white hover:text-slate-900 hover:shadow-2xs"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <span
                          className={`h-1.5 w-1.5 rounded-full transition-all ${
                            isActive
                              ? "bg-gradient-to-r from-amber-500 to-red-500 ring-2 ring-amber-400/30"
                              : "bg-slate-300 group-hover:bg-amber-400"
                          }`}
                        />
                        <span>{item.label}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </aside>
  );
}

"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MODULE_SIDEBARS } from "@/data/navigation";
import { useAuth } from "./AuthContext";
import { canAccessPath } from "@/utils/permissions";

export default function ModuleSidebar() {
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

  return (
    <aside className="w-full shrink-0 border-b border-slate-200/80 bg-slate-50/40 px-4 py-6 md:w-60 md:border-r md:border-b-0">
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

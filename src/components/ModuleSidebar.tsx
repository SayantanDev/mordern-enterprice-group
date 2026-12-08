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
    <aside className="w-full shrink-0 border-b border-slate-200 bg-white px-5 py-6 md:w-56 md:border-r md:border-b-0">
      <div className="space-y-6">
        {visibleGroups.map((group) => (
          <div key={group.heading}>
            <h3 className="mb-2.5 text-[11px] font-bold uppercase tracking-wide text-slate-900">
              {group.heading}
            </h3>
            <ul className="space-y-1.5">
              {group.items.map((item) => {
                const isActive = pathname === item.href;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={`block text-[12.5px] transition-colors ${
                        isActive
                          ? "font-medium text-[#6d3bd6]"
                          : "text-slate-600 hover:text-[#6d3bd6]"
                      }`}
                    >
                      {item.label}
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

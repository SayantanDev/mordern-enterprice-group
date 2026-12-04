
"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { findSidebarItemByPath } from "@/data/navigation";

export default function DynamicModulePage() {
  const pathname = usePathname();

  // Remove "/section" to match MODULE_SIDEBARS href values
  const sidebarPath = pathname.replace(/^\/section/, "");

  // Find matching sidebar item
  const item = findSidebarItemByPath(sidebarPath);

  // Extract module and remaining route segments
  const segments = pathname.split("/").filter(Boolean).slice(1);

  // Generate page title
  const title =
    item?.label ||
    segments
      .map((s) => s.replace(/-/g, " "))
      .map((s) => s.replace(/\b\w/g, (c) => c.toUpperCase()))
      .join(" — ");

  return (
    <div className="bg-white px-5 py-6 sm:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {segments.join(" / ")}
          </p>

          <h1 className="mt-1 text-[22px] font-bold tracking-tight text-slate-900">
            {title}
          </h1>
        </div>

        <Link
          href="/section/sales/invoices"
          className="rounded border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Go to Sales Invoices
        </Link>
      </div>

      <div className="rounded-md border border-slate-200 bg-slate-50/70 p-6">
        <h2 className="text-sm font-semibold text-slate-900">
          Dynamic Page Ready ({title})
        </h2>

        <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
          This route is rendered dynamically via{" "}
          <code className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[11px]">
            src/app/section/(portal)/[module]/[...slug]/page.tsx
          </code>
          .

          {item?.apiEndpoint && (
            <>
              {" "}
              Connect it to{" "}
              <code className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[11px] font-semibold text-[#6d3bd6]">
                {item.apiEndpoint}
              </code>{" "}
              when you wire your backend data.
            </>
          )}
        </p>
      </div>
    </div>
  );
}

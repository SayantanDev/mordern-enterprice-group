"use client";

import React, { useEffect, useState } from "react";

interface FooterProps {
  companyName?: string;
  developedBy?: string;
  sticky?: boolean;
}

export default function Footer({
  companyName = "Modern Enterprise",
  developedBy = "FLAAMANT",
  sticky = true,
}: FooterProps) {
  const [year, setYear] = useState<number | null>(null);

  useEffect(() => {
    setYear(new Date().getFullYear());
  }, []);

  return (
    <footer
      className={`relative w-full border-t border-slate-200/70 bg-white/80 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/80 ${
        sticky ? "sticky bottom-0 z-20" : ""
      }`}
    >
      {/* gradient accent line on top */}
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-500/60 to-transparent" />

      <div className="mx-auto flex w-full max-w-7xl flex-col items-center justify-between gap-3 px-4 py-3.5 text-xs text-slate-500 dark:text-slate-400 sm:flex-row sm:px-6 lg:px-20">
        {/* left: copyright */}
        <span className="flex items-center gap-1.5 text-center sm:text-left">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-cyan-500 shadow-[0_0_8px] shadow-cyan-500/60" />
          &copy; {year ?? ""}{" "}
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            {companyName}
          </span>
          <span className="hidden sm:inline">. All rights reserved</span>
        </span>

        {/* right: developed by badge */}
        <a
          href="https://flaamant.com"
          target="_blank"
          rel="noopener noreferrer"
          className="group inline-flex items-center gap-2 rounded-full border border-cyan-500/20 bg-cyan-500/5 px-3 py-1 text-[11.5px] transition-all duration-300 hover:border-cyan-500/40 hover:bg-cyan-500/10 hover:shadow-[0_0_14px] hover:shadow-cyan-500/20"
        >
          <span className="text-cyan-600/80 dark:text-cyan-400/80">
            Developed by
          </span>

          {/* FLAAMANT logo */}

          <span className="font-bold uppercase tracking-wide bg-gradient-to-r from-cyan-500 to-blue-600 bg-clip-text text-transparent transition-transform duration-300 group-hover:translate-x-0.5">
            {developedBy}
          </span>
          <img
            src="https://flaamant.com/_next/static/media/logo.cc132c14.png"
            alt={developedBy}
            className="h-5 w-auto object-contain transition-transform duration-300 group-hover:scale-110"
            loading="lazy"
          />
        </a>
      </div>
    </footer>
  );
}

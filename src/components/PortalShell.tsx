"use client";

import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Navbar from "./Navbar";
import ModuleSidebar from "./ModuleSidebar";
import Footer from "./Footer";

export default function PortalShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [userName, setUserName] = useState("ADMIN");

  useEffect(() => {
    const rawUser = localStorage.getItem("meg_demo_user");

    if (!rawUser) {
      document.cookie = "meg_demo_auth=; path=/; max-age=0";
      router.replace("/section/login");
      return;
    }

    try {
      const parsed = JSON.parse(rawUser) as {
        fullName?: string;
        username?: string;
      };

      setUserName(
        parsed.fullName ||
          parsed.username?.toUpperCase() ||
          "ADMIN"
      );
    } catch {
      setUserName("ADMIN");
    }
  }, [router]);

  const isDashboard = pathname === "/section/dashboard";

  return (
    <div
      className={`flex min-h-screen flex-col text-slate-800 ${
        isDashboard ? "bg-[#f8f9fc]" : "bg-white"
      }`}
    >
      <Navbar userName={userName} />

      <div className="flex w-full flex-1 flex-col md:flex-row">
        <ModuleSidebar />

        <main className="flex-1 overflow-x-auto">
          {children}
        </main>
      </div>

      <Footer />
    </div>
  );
}

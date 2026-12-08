import React, { Suspense } from "react";
import PortalShell from "@/components/PortalShell";

export default function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <PortalShell>{children}</PortalShell>
    </Suspense>
  );
}

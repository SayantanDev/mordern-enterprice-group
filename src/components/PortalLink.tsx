"use client";

import React, { useEffect, useSyncExternalStore } from "react";
import Link, { useLinkStatus } from "next/link";
import { getClientToken, getStoredUser, warmUpServer } from "@/utils/clientAuth";
import { getDefaultLandingPath } from "@/utils/permissions";

const LOGIN_PATH = "/section/login";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

// Signed-in users skip the login page. The proxy and PortalShell still verify
// the session, so a stale value here only leads back to the login page.
function getPortalPath() {
  return getClientToken() ? getDefaultLandingPath(getStoredUser()) : LOGIN_PATH;
}

function LinkLabel({ children }: { children: React.ReactNode }) {
  const { pending } = useLinkStatus();
  return <span aria-live="polite">{pending ? "Opening portal..." : children}</span>;
}

export default function PortalLink({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const href = useSyncExternalStore(subscribe, getPortalPath, () => LOGIN_PATH);

  useEffect(() => {
    warmUpServer();
  }, []);

  return (
    <Link href={href} className={className}>
      <LinkLabel>{children}</LinkLabel>
    </Link>
  );
}

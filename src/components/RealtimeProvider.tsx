"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useAuth } from "./AuthContext";

export interface ClientRealtimeEvent {
  collection: string;
  id?: string | number;
  action: "create" | "update" | "delete" | "restore";
  actorId?: number;
  actorName?: string;
  at: string;
}

type Listener = (ev: ClientRealtimeEvent) => void;

interface RealtimeContextValue {
  connected: boolean;
  lastEvent: ClientRealtimeEvent | null;
  subscribe: (listener: Listener) => () => void;
}

const RealtimeContext = createContext<RealtimeContextValue>({
  connected: false,
  lastEvent: null,
  subscribe: () => () => {},
});

const COLLECTION_LABELS: Record<string, string> = {
  sales_invoices: "Sales Invoices",
  sales_quotations: "Sales Quotations",
  sales_payments: "Sales Payments",
  sales_returns: "Sales Returns",
  purchase_invoices: "Purchase Invoices",
  purchase_payments: "Purchase Payments",
  purchase_returns: "Purchase Returns",
  items: "Items",
  item_categories: "Item Categories",
  item_brands: "Item Brands",
  uoms: "UOMs",
  customers: "Customers",
  suppliers: "Suppliers",
  expenses: "Expenses",
  expense_categories: "Expense Categories",
  referred_by: "Referred By",
  staff: "Staff",
  users: "Users",
  company: "Company Details",
};

const ACTION_VERBS: Record<ClientRealtimeEvent["action"], string> = {
  create: "added",
  update: "updated",
  delete: "deleted",
  restore: "restored",
};

export function formatRealtimeNotice(ev: ClientRealtimeEvent): string {
  const label = COLLECTION_LABELS[ev.collection] || ev.collection.replace(/_/g, " ");
  const verb = ACTION_VERBS[ev.action] || "updated";
  const who = ev.actorName ? ` by ${ev.actorName}` : "";
  const ref = ev.id !== undefined ? ` #${ev.id}` : "";
  return `${label}${ref} ${verb}${who}`;
}

export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [connected, setConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState<ClientRealtimeEvent | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const listenersRef = useRef<Set<Listener>>(new Set());
  const userIdRef = useRef<number | undefined>(user?._id);
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    userIdRef.current = user?._id;
  }, [user?._id]);

  useEffect(() => {
    if (!user) return;

    const es = new EventSource("/api/events");

    const onConnected = () => {
      setConnected(true);
    };

    const onChange = (e: MessageEvent) => {
      try {
        const ev = JSON.parse(String(e.data)) as ClientRealtimeEvent;
        setLastEvent(ev);
        listenersRef.current.forEach((fn) => {
          try {
            fn(ev);
          } catch {
            // ignore listener failures
          }
        });

        const currentUserId = userIdRef.current;
        if (!ev.actorId || (currentUserId && ev.actorId !== currentUserId)) {
          setNotice(formatRealtimeNotice(ev));
          if (noticeTimerRef.current) {
            window.clearTimeout(noticeTimerRef.current);
          }
          noticeTimerRef.current = window.setTimeout(() => {
            setNotice(null);
          }, 3000);
        }
      } catch {
        // ignore malformed payload
      }
    };

    const onError = () => {
      setConnected(false);
    };

    es.addEventListener("connected", onConnected);
    es.addEventListener("change", onChange);
    es.onerror = onError;

    return () => {
      setConnected(false);
      es.removeEventListener("connected", onConnected);
      es.removeEventListener("change", onChange);
      es.close();
      if (noticeTimerRef.current) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, [user]);

  const value = useMemo<RealtimeContextValue>(
    () => ({
      connected,
      lastEvent,
      subscribe: (listener: Listener) => {
        listenersRef.current.add(listener);
        return () => {
          listenersRef.current.delete(listener);
        };
      },
    }),
    [connected, lastEvent]
  );

  return (
    <RealtimeContext.Provider value={value}>
      {children}
      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-12 left-5 z-40 flex items-center gap-2 rounded-xl border border-amber-400/50 bg-neutral-900/95 px-3.5 py-2 text-[11.5px] font-semibold text-amber-100 shadow-xl backdrop-blur-md print:hidden"
        >
          <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
          <span>Synced: {notice}</span>
        </div>
      )}
    </RealtimeContext.Provider>
  );
}

export function useRealtime() {
  return useContext(RealtimeContext);
}

export interface UseLiveRefreshOptions {
  paused?: boolean;
  onPausedEvent?: (ev: ClientRealtimeEvent) => void;
  refreshOnFocus?: boolean;
}

export function useLiveRefresh(
  collections: string | string[],
  onRefresh: () => void,
  options: UseLiveRefreshOptions = {}
) {
  const { subscribe } = useRealtime();
  const { paused = false, onPausedEvent, refreshOnFocus = true } = options;

  const collectionsKey = Array.isArray(collections)
    ? collections.join(",")
    : collections;

  const onRefreshRef = useRef(onRefresh);
  const pausedRef = useRef(paused);
  const onPausedEventRef = useRef(onPausedEvent);
  const lastFocusRefreshRef = useRef(0);

  useEffect(() => {
    onRefreshRef.current = onRefresh;
    pausedRef.current = paused;
    onPausedEventRef.current = onPausedEvent;
  }, [onRefresh, paused, onPausedEvent]);

  useEffect(() => {
    const watched = new Set(
      collectionsKey
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean)
    );
    let debounceTimer: number | null = null;

    const unsubscribe = subscribe((ev) => {
      if (!watched.has(ev.collection)) return;
      if (pausedRef.current) {
        onPausedEventRef.current?.(ev);
        return;
      }
      if (debounceTimer) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        lastFocusRefreshRef.current = Date.now();
        onRefreshRef.current();
      }, 300);
    });

    const handleVisibilityOrFocus = () => {
      if (!refreshOnFocus || pausedRef.current) return;
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now - lastFocusRefreshRef.current < 12000) return;
      lastFocusRefreshRef.current = now;
      onRefreshRef.current();
    };

    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    return () => {
      unsubscribe();
      if (debounceTimer) window.clearTimeout(debounceTimer);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, [collectionsKey, refreshOnFocus, subscribe]);
}

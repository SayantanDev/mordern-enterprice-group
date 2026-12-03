"use client";

import { useEffect, useState } from "react";

type TimeData = { time: string; random: number };

async function fetchTime(): Promise<TimeData> {
  const res = await fetch("/api/time", { cache: "no-store" });
  return res.json();
}

// Client-rendered page: data is fetched in the browser after hydration.
export default function CsrPage() {
  const [data, setData] = useState<TimeData | null>(null);

  useEffect(() => {
    let active = true;
    fetchTime().then((d) => {
      if (active) setData(d);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 p-10">
      <h1 className="text-2xl font-semibold">Client-side rendered</h1>
      {data ? (
        <p>
          Fetched in the browser at <code>{data.time}</code> (random:{" "}
          {data.random})
        </p>
      ) : (
        <p>Loading…</p>
      )}
      <button
        onClick={() => fetchTime().then(setData)}
        className="w-fit rounded-md bg-black px-4 py-2 text-white dark:bg-white dark:text-black"
      >
        Refetch
      </button>
    </main>
  );
}

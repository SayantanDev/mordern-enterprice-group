"use client";

import { useState } from "react";

// Client Component: hydrated in the browser, so it can use state and events.
export default function Counter() {
  const [count, setCount] = useState(0);
  return (
    <button
      onClick={() => setCount((c) => c + 1)}
      className="rounded-md bg-black px-4 py-2 text-white dark:bg-white dark:text-black"
    >
      Clicked {count} times
    </button>
  );
}

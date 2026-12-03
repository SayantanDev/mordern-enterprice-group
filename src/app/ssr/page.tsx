import { Suspense } from "react";
import { connection } from "next/server";
import Counter from "@/components/Counter";

// Rendered on the server for every request. connection() opts this part
// out of prerendering; Suspense lets the static shell stream first.
async function RequestTime() {
  await connection();
  const renderedAt = new Date().toISOString();
  return <code>{renderedAt}</code>;
}

export default function SsrPage() {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 p-10">
      <h1 className="text-2xl font-semibold">Server-side rendered</h1>
      <p>
        This HTML was rendered on the server at{" "}
        <Suspense fallback={<code>…</code>}>
          <RequestTime />
        </Suspense>
        . Refresh the page and the time changes.
      </p>
      <p>A Client Component inside a server-rendered page:</p>
      <Counter />
    </main>
  );
}

import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 p-10">
      <h1 className="text-3xl font-semibold">Modern Enterprise Group</h1>
      <p>This project uses both server-side and client-side rendering.</p>
      <ul className="flex flex-col gap-2 underline">
        <li>
          <Link href="/ssr">Server-side rendered page (/ssr)</Link>
        </li>
        <li>
          <Link href="/csr">Client-side rendered page (/csr)</Link>
        </li>
      </ul>
    </main>
  );
}

import Link from "next/link";
import BrandLogo from "@/components/BrandLogo";

export default function Home() {
  return (
    <div className="min-h-screen bg-[#f8f9fc] text-slate-900">
      {/* Public Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <BrandLogo size="md" />
            <div>
              <span className="block text-sm font-bold tracking-tight text-slate-900">
                Modern Enterprise Group
              </span>
              <span className="block text-[11px] text-slate-500">
                Glass, Hardware &amp; Architectural Solutions
              </span>
            </div>
          </div>

          <Link
            href="/section/login"
            className="rounded-md bg-[#6d3bd6] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#5c2ec2]"
          >
            Portal Login
          </Link>
        </div>
      </header>

      {/* Hero Section */}
      <main className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
        <div className="max-w-2xl">
          <span className="inline-block rounded-full bg-[#6d3bd6]/10 px-3 py-1 text-xs font-semibold text-[#6d3bd6]">
            Welcome to Modern Enterprise Group
          </span>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl">
            Quality Glass, Hardware &amp; Enterprise Supply
          </h1>
          <p className="mt-4 text-base leading-relaxed text-slate-600">
            Delivering precision-cut glass, architectural fittings, and reliable
            wholesale &amp; retail supply for residential and commercial projects.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Link
              href="/section/login"
              className="rounded-md bg-[#6d3bd6] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#5c2ec2]"
            >
              Go to Admin Section
            </Link>
            <a
              href="#services"
              className="rounded-md border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
            >
              Our Services
            </a>
          </div>
        </div>

        {/* Highlights Grid */}
        <section
          id="services"
          className="mt-16 grid grid-cols-1 gap-6 sm:grid-cols-3"
        >
          <div className="rounded-lg border border-slate-200 bg-white p-6">
            <h2 className="text-sm font-bold text-slate-900">
              Architectural Glass
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Plain, toughened, and custom-polished glass sheets in multiple
              thicknesses for windows, partitions, and facades.
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-6">
            <h2 className="text-sm font-bold text-slate-900">
              Hardware &amp; Fittings
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Shower handles, rollers, adhesives, and precision hardware built
              for long-lasting installations.
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-6">
            <h2 className="text-sm font-bold text-slate-900">
              Wholesale &amp; Retail
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Fast order processing, transparent billing, and dependable
              delivery tracking for contractors and walk-in customers.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}

import Link from "next/link";

export default function OfflinePage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#07131d] px-6 text-[#f4f8fb]">
      <section className="max-w-md text-center">
        <p className="font-mono text-sm font-semibold uppercase tracking-[0.2em] text-[#8ed8f8]">
          Open Break Surf
        </p>
        <h1 className="mt-4 text-3xl font-semibold">You are offline</h1>
        <p className="mt-3 text-base leading-7 text-[#c7d6df]">
          Forecast updates need a connection. Reconnect, then try loading the
          app again.
        </p>
        <Link
          className="mt-8 inline-flex rounded-md bg-[#f4f8fb] px-5 py-3 font-semibold text-[#07131d]"
          href="/app"
        >
          Try again
        </Link>
      </section>
    </main>
  );
}

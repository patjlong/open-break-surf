import { AuthForm } from "@/components/app/auth-form";
import { BrandMark } from "@/components/app/brand-mark";

export const dynamic = "force-dynamic";

type LoginPageProps = { searchParams: Promise<{ next?: string; error?: string }> };

function safeNext(value: string | undefined) {
  return value?.startsWith("/app") && !value.startsWith("//") ? value : "/app";
}

const errorMessages: Record<string, string> = {
  callback: "We could not finish signing you in. Request a new link and try again.",
  configuration: "Authentication is not configured for this build.",
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  return (
    <main className="relative min-h-dvh overflow-hidden bg-[#071724] px-4 py-7 text-[#f3fbfa] sm:px-8 lg:px-12">
      <div aria-hidden="true" className="absolute inset-y-0 right-0 hidden w-[42%] border-l border-[#183746] bg-[#0a1e2b] lg:block" />
      <div className="relative mx-auto flex min-h-[calc(100dvh-3.5rem)] max-w-6xl flex-col">
        <header><BrandMark href="/" /></header>
        <div className="grid flex-1 items-center gap-12 py-12 lg:grid-cols-[1.05fr_0.95fr]">
          <section className="max-w-xl lg:pr-14" aria-labelledby="login-heading">
            <p className="mb-5 text-xs font-semibold tracking-[0.22em] text-[#69e6cf] uppercase">Know before you go</p>
            <h1 id="login-heading" className="text-4xl font-semibold tracking-[-0.045em] text-balance sm:text-5xl lg:text-6xl">Your surf day, with the source left on.</h1>
            <p className="mt-6 max-w-lg text-base leading-7 text-[#b7c9cf] sm:text-lg">Open Break keeps forecasts transparent and your session history private. Sign in to tune the experience around your spots, skill, and gear.</p>
          </section>
          <section className="w-full max-w-md justify-self-end" aria-label="Account access">
            <AuthForm nextPath={safeNext(params.next)} initialError={params.error ? errorMessages[params.error] ?? "Sign-in failed. Please try again." : undefined} />
          </section>
        </div>
      </div>
    </main>
  );
}

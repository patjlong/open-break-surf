import { redirect } from "next/navigation";

import { DesktopNav, MobileNav, SignOutButton } from "@/components/app/app-nav";
import { AppToaster } from "@/components/app/app-toaster";
import { BrandMark } from "@/components/app/brand-mark";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  let email: string | undefined;
  if (configured) {
    const { data: { user } } = await (await createClient()).auth.getUser();
    if (!user) redirect("/login?next=/app");
    email = user.email;
  }
  return (
    <div className="dark min-h-dvh bg-background text-foreground [color-scheme:dark]">
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[90rem] items-center gap-5 px-4 sm:px-6 lg:px-10">
          <BrandMark />
          <div className="ml-auto flex items-center gap-4"><DesktopNav /><span className="hidden max-w-40 truncate text-xs text-muted-foreground xl:block">{email}</span><SignOutButton /></div>
        </div>
      </header>
      <main className="mx-auto min-h-[calc(100dvh-4rem)] max-w-[90rem] px-4 pb-28 pt-8 sm:px-6 md:pb-12 lg:px-10 lg:pt-12">{children}</main>
      <MobileNav />
      <AppToaster />
    </div>
  );
}

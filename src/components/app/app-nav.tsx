"use client";

import { Bell, BookOpen, Gauge, LogOut, Settings, Waves } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

const navItems = [
  { href: "/app", label: "Dashboard", icon: Gauge },
  { href: "/app/sessions", label: "Sessions", icon: BookOpen },
  { href: "/app/quiver", label: "Quiver", icon: Waves },
  { href: "/app/alerts", label: "Alerts", icon: Bell },
  { href: "/app/settings", label: "Settings", icon: Settings },
] as const;

function isActive(pathname: string, href: string) {
  return href === "/app" ? pathname === href : pathname.startsWith(href);
}

export function DesktopNav() {
  const pathname = usePathname();
  return <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">{navItems.map(({ href, label }) => <Link key={href} href={href} aria-current={isActive(pathname, href) ? "page" : undefined} className={cn("rounded-md px-3 py-2 text-sm font-medium text-muted-foreground outline-none transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring", isActive(pathname, href) && "bg-secondary text-primary")}>{label}</Link>)}</nav>;
}

export function MobileNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Mobile primary" className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur md:hidden">
      <ul className="grid grid-cols-5">{navItems.map(({ href, label, icon: Icon }) => { const active = isActive(pathname, href); return <li key={href}><Link href={href} aria-current={active ? "page" : undefined} className={cn("flex min-h-12 flex-col items-center justify-center gap-1 rounded-md px-1 text-[0.65rem] font-medium text-muted-foreground outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring", active && "bg-secondary text-primary")}><Icon className="size-[1.1rem]" strokeWidth={1.8} aria-hidden="true" /><span>{label}</span></Link></li>; })}</ul>
    </nav>
  );
}

export function SignOutButton() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  function signOut() { startTransition(async () => {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) { toast.error("Authentication is not configured for this build."); return; }
    const { error } = await createClient().auth.signOut();
    if (error) { toast.error(error.message); return; }
    router.replace("/login"); router.refresh();
  }); }
  return <Button type="button" variant="ghost" size="sm" onClick={signOut} disabled={isPending} className="text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:ring-ring"><LogOut aria-hidden="true" /><span className="hidden lg:inline">{isPending ? "Signing out" : "Sign out"}</span><span className="sr-only lg:hidden">{isPending ? "Signing out" : "Sign out"}</span></Button>;
}

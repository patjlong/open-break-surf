import Image from "next/image";
import Link from "next/link";
const navigation = [{ href: "/sources", label: "Our sources" }, { href: "/partners", label: "For shops" }, { href: "/safety", label: "Safety" }] as const;
export function SiteHeader() {
  return <header className="border-b border-border/80 bg-background/95">
    <div className="mx-auto flex min-h-16 w-full max-w-7xl items-center justify-between gap-4 px-5 sm:px-8 lg:px-12">
      <Link href="/" aria-label="Open Break Surf home" className="inline-flex items-center gap-3 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"><Image src="/brand/badge.svg" alt="" aria-hidden="true" width={36} height={36} priority /><span className="text-sm font-semibold text-foreground sm:text-base">Open Break Surf</span></Link>
      <nav aria-label="Primary navigation" className="hidden items-center gap-7 md:flex">{navigation.map((item) => <Link key={item.href} href={item.href} className="rounded-sm text-sm font-medium text-muted-foreground outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring">{item.label}</Link>)}</nav>
      <Link href="/app" className="inline-flex min-h-10 shrink-0 items-center rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground outline-none hover:bg-primary focus-visible:ring-2 focus-visible:ring-ring">Open the forecast</Link>
    </div>
    <nav aria-label="Mobile navigation" className="flex items-center justify-center gap-6 border-t border-border px-5 py-3 md:hidden">{navigation.map((item) => <Link key={item.href} href={item.href} className="rounded-sm text-xs font-semibold text-muted-foreground outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring">{item.label}</Link>)}</nav>
  </header>;
}

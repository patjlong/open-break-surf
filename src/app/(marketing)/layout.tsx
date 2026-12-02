import type { Metadata } from "next";
import { SiteFooter } from "@/components/marketing/site-footer";
import { SiteHeader } from "@/components/marketing/site-header";
export const metadata: Metadata = { title: { default: "Open Break Surf | Know before you go", template: "%s | Open Break Surf" }, description: "Transparent Virginia Beach surf forecasts built from open public data." };
export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-screen flex-col bg-background font-sans text-foreground selection:bg-primary selection:text-primary-foreground"><SiteHeader /><main className="flex-1">{children}</main><SiteFooter /></div>;
}

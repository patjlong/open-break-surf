import type { Metadata } from "next";
import { Camera, Monitor, ShieldCheck } from "lucide-react";
import { PageIntro } from "@/components/marketing/page-intro";

export const metadata: Metadata = { title: "Partners", description: "Free TV mode for Virginia Beach surf shops." };
const benefits = [
  { icon: Monitor, title: "A broadcast display", copy: "A clear, glanceable screen built for the shop floor, not a stretched phone dashboard." },
  { icon: Camera, title: "Cams + conditions", copy: "Show local camera views alongside swell, wind, tide, and hazards when those feeds are available." },
  { icon: ShieldCheck, title: "Attribution included", copy: "Every forecast value keeps its agency and freshness visible. No mystery numbers on your wall." },
] as const;

export default function PartnersPage() {
  return (
    <>
      <PageIntro eyebrow="For Virginia Beach surf shops" title="The morning check, on the shop TV." description="Open Break TV mode is a free, no-login broadcast view for shops that want local cams and conditions on screen with the sources in plain sight." />
      <div className="mx-auto w-full max-w-7xl px-5 py-16 sm:px-8 sm:py-20 lg:px-12">
        <section aria-labelledby="shop-benefits" className="grid gap-px overflow-hidden rounded-3xl border border-border bg-secondary md:grid-cols-2">
          <h2 id="shop-benefits" className="sr-only">TV mode benefits</h2>
          {benefits.map((item, index) => (
            <article key={item.title} className={`bg-card p-7 sm:p-9 ${index === 0 ? "md:col-span-2 md:grid md:grid-cols-[auto_1fr] md:gap-x-10" : ""}`}>
              <item.icon aria-hidden="true" className="size-5 text-primary" />
              <div>
                <h3 className="mt-8 text-xl font-semibold text-foreground md:mt-0">{item.title}</h3>
                <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground">{item.copy}</p>
              </div>
            </article>
          ))}
        </section>
        <section className="mt-16 grid gap-8 border-y border-border py-12 md:grid-cols-[0.8fr_1.2fr] md:gap-16">
          <h2 className="text-3xl font-semibold text-foreground">Local screen, locally managed.</h2>
          <div className="space-y-4 text-base leading-7 text-muted-foreground">
            <p>The free tier includes a shop promo slot within TV mode. Placement and content are managed directly by Open Break so the display stays useful and consistent.</p>
            <p>There is no public submission form. If your shop wants a screen, email us and we will coordinate setup and promo details with you.</p>
            <a href="mailto:contact@example.com?subject=Open%20Break%20Surf%20TV%20mode" className="inline-flex min-h-12 items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground outline-none hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring">Email about TV mode</a>
          </div>
        </section>
        <section id="support" aria-labelledby="support-title" className="grid scroll-mt-24 gap-6 py-14 md:grid-cols-[0.8fr_1.2fr] md:gap-16">
          <h2 id="support-title" className="text-2xl font-semibold text-foreground">Support Open Break</h2>
          <p className="max-w-2xl text-base leading-7 text-muted-foreground">Donations keep the free forecast running. Email <a className="font-semibold text-primary underline underline-offset-4" href="mailto:contact@example.com?subject=Support%20Open%20Break">contact@example.com</a> if you would like to help.</p>
        </section>
      </div>
    </>
  );
}

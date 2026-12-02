export function ContentSection({ title, children }: { eyebrow?: string; title: string; children: React.ReactNode }) {
  return (
    <section className="border-b border-border py-12 last:border-b-0 sm:py-16">
      <div className="grid gap-6 md:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)] md:gap-14">
        <h2 className="text-2xl font-semibold tracking-[-0.025em] text-foreground sm:text-3xl">{title}</h2>
        <div className="space-y-4 text-base leading-7 text-muted-foreground">{children}</div>
      </div>
    </section>
  );
}

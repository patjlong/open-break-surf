interface PageIntroProps {
  eyebrow: string;
  title: string;
  description: string;
  emphasizeEyebrow?: boolean;
}

export function PageIntro({ eyebrow, title, description, emphasizeEyebrow = false }: PageIntroProps) {
  return (
    <header className="border-b border-border/80 bg-card">
      <div className="mx-auto w-full max-w-7xl px-5 py-16 sm:px-8 sm:py-20 lg:px-12 lg:py-24">
        <p className={emphasizeEyebrow ? "font-mono text-xs font-semibold tracking-[0.18em] text-primary uppercase" : "text-sm font-semibold text-primary"}>{eyebrow}</p>
        <h1 className="mt-5 max-w-4xl text-4xl leading-[1.05] font-semibold tracking-[-0.035em] text-foreground sm:text-6xl">{title}</h1>
        <p className="mt-6 max-w-2xl text-base leading-7 text-muted-foreground sm:text-lg sm:leading-8">{description}</p>
      </div>
    </header>
  );
}

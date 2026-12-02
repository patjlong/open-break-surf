import Image from "next/image";
import Link from "next/link";

export function BrandMark({ href = "/app" }: { href?: string }) {
  return (
    <Link href={href} className="group inline-flex items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background" aria-label="Open Break home">
      <Image src="/brand/badge.svg" alt="" aria-hidden="true" width={34} height={34} className="transition-transform group-hover:scale-105" priority />
      <span className="text-[0.94rem] font-semibold text-foreground">Open Break</span>
    </Link>
  );
}

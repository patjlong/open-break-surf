import { z } from "zod";

import { QuiverManager } from "@/components/quiver/quiver-manager";
import type { QuiverItem } from "@/components/quiver/types";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const rowSchema = z.object({
  id: z.string().uuid(),
  kind: z.enum(["board", "wetsuit", "accessory"]),
  label: z.string(),
  board_type: z.enum(["shortboard", "fish", "funboard", "longboard", "groveler", "gun", "soft-top"]).nullable(),
  length_in: z.number().nullable(),
  volume_l: z.number().nullable(),
  wetsuit_thickness_mm: z.string().nullable(),
  accessory_type: z.enum(["boots", "gloves", "hood"]).nullable(),
  size: z.string().nullable(),
  notes: z.string().nullable(),
});

function parseItems(data: unknown): QuiverItem[] {
  const rows = z.array(z.unknown()).safeParse(data);
  if (!rows.success) return [];
  return rows.data.flatMap((value) => {
    const row = rowSchema.safeParse(value);
    if (!row.success) return [];
    return [{
      id: row.data.id,
      kind: row.data.kind,
      label: row.data.label,
      boardType: row.data.board_type ?? undefined,
      lengthIn: row.data.length_in ?? undefined,
      volumeL: row.data.volume_l ?? undefined,
      wetsuitThicknessMm: row.data.wetsuit_thickness_mm ?? undefined,
      accessoryType: row.data.accessory_type ?? undefined,
      size: row.data.size ?? undefined,
      notes: row.data.notes ?? undefined,
    }];
  });
}

export default async function QuiverPage() {
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  let items: QuiverItem[] = [];
  let loadError: string | undefined;
  if (configured) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const result = await supabase.from("quiver_items").select("id, kind, label, board_type, length_in, volume_l, wetsuit_thickness_mm, accessory_type, size, notes").eq("user_id", user.id).eq("is_active", true).order("created_at", { ascending: true });
      items = parseItems(result.data);
      if (result.error) loadError = "Your saved gear could not be loaded. Try refreshing the page.";
    }
  }
  return (
    <section className="mx-auto max-w-5xl" aria-labelledby="quiver-title">
      <header className="mb-9 max-w-2xl"><h1 id="quiver-title" className="text-3xl font-semibold tracking-[-0.035em] sm:text-4xl">My Quiver</h1><p className="mt-3 text-base leading-7 text-muted-foreground">Keep the gear you actually use close at hand, so Scope can recommend a setup that fits the conditions.</p></header>
      {loadError ? <div role="alert" className="mb-6 rounded-lg border border-border bg-secondary px-4 py-3 text-sm text-foreground">{loadError}</div> : null}
      <QuiverManager initialItems={items} configurationNotice={!configured} />
    </section>
  );
}

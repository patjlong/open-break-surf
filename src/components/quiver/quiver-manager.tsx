"use client";

import { Pencil, Plus, Trash2, Waves } from "lucide-react";
import { FormEvent, useState, useTransition } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { deleteQuiverItem, upsertQuiverItem, type QuiverItemInput } from "@/lib/user/actions";
import type { QuiverItem } from "@/components/quiver/types";

const boardTypes = ["shortboard", "fish", "funboard", "longboard", "groveler", "gun", "soft-top"] as const;
const accessoryTypes = ["boots", "gloves", "hood"] as const;
const itemSchema = z.object({
  kind: z.enum(["board", "wetsuit", "accessory"]),
  label: z.string().trim().min(1, "Add a label.").max(80, "Keep the label under 80 characters."),
  boardType: z.enum(boardTypes).optional(),
  lengthIn: z.number().positive().max(180).optional(),
  volumeL: z.number().positive().max(200).optional(),
  wetsuitThicknessMm: z.string().trim().max(40).optional(),
  accessoryType: z.enum(accessoryTypes).optional(),
  size: z.string().trim().max(40).optional(),
  notes: z.string().trim().max(500).optional(),
}).superRefine((item, context) => {
  if (item.kind === "board" && (!item.boardType || !item.lengthIn)) context.addIssue({ code: "custom", message: "Choose a board type and enter its length." });
  if (item.kind === "wetsuit" && !item.wetsuitThicknessMm) context.addIssue({ code: "custom", message: "Add the wetsuit thickness." });
  if (item.kind === "accessory" && (!item.accessoryType || !item.size)) context.addIssue({ code: "custom", message: "Choose an accessory type and add its size." });
});

type Kind = QuiverItemInput["kind"];
const groupCopy: Record<Kind, { title: string; empty: string }> = {
  board: { title: "Boards", empty: "Add a board so recommendations can match the right shape to the day." },
  wetsuit: { title: "Wetsuits", empty: "Add a wetsuit so cold-water recommendations fit what you can wear." },
  accessory: { title: "Accessories", empty: "Add cold-water gear so recommendations know when your setup is complete." },
};

function formatLength(inches?: number) {
  if (!inches) return "";
  const feet = Math.floor(inches / 12);
  const remainder = Math.round((inches - feet * 12) * 10) / 10;
  return `${feet}'${remainder}\"`;
}

function parseLength(value: string) {
  const match = value.trim().match(/^(\d{1,2})\s*'\s*(\d{1,2}(?:\.\d+)?)\s*\"?$/);
  if (!match) return undefined;
  const feet = Number(match[1]);
  const inches = Number(match[2]);
  return inches < 12 ? feet * 12 + inches : undefined;
}

function titleCase(value: string) { return value.split("-").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" "); }

export function QuiverManager({ initialItems, configurationNotice }: { initialItems: QuiverItem[]; configurationNotice?: boolean }) {
  const [items, setItems] = useState(initialItems);
  const [editor, setEditor] = useState<{ open: boolean; kind: Kind; item?: QuiverItem }>({ open: false, kind: "board" });
  const [deleting, setDeleting] = useState<QuiverItem | null>(null);
  const [isPending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const kind = editor.kind;
    const accessoryType = kind === "accessory" ? String(form.get("accessoryType")) as (typeof accessoryTypes)[number] : undefined;
    const input = {
      kind,
      label: kind === "accessory" && accessoryType ? titleCase(accessoryType) : String(form.get("label") ?? ""),
      boardType: kind === "board" ? String(form.get("boardType")) as (typeof boardTypes)[number] : undefined,
      lengthIn: kind === "board" ? parseLength(String(form.get("length") ?? "")) : undefined,
      volumeL: kind === "board" && form.get("volumeL") ? Number(form.get("volumeL")) : undefined,
      wetsuitThicknessMm: kind === "wetsuit" ? String(form.get("thickness") ?? "") : undefined,
      accessoryType,
      size: kind === "accessory" ? String(form.get("size") ?? "") : undefined,
      notes: kind === "board" ? String(form.get("notes") ?? "") : undefined,
    } satisfies QuiverItemInput;
    const parsed = itemSchema.safeParse(input);
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Check the gear details."); return; }
    startTransition(async () => {
      const result = await upsertQuiverItem({ ...parsed.data, id: editor.item?.id });
      if (!result.ok || !result.data) { toast.error(result.error ?? "Gear could not be saved."); return; }
      const saved = { ...parsed.data, id: result.data.id };
      setItems((current) => editor.item ? current.map((item) => item.id === editor.item?.id ? saved : item) : [...current, saved]);
      setEditor({ open: false, kind });
      toast.success(editor.item ? "Gear updated." : "Gear added.");
    });
  }

  function confirmDelete() {
    if (!deleting) return;
    startTransition(async () => {
      const result = await deleteQuiverItem(deleting.id);
      if (!result.ok) { toast.error(result.error ?? "Gear could not be deleted."); return; }
      setItems((current) => current.filter((item) => item.id !== deleting.id));
      setDeleting(null);
      toast.success("Gear removed.");
    });
  }

  return (
    <div className="space-y-8">
      {configurationNotice ? <div role="status" className="rounded-lg border border-border bg-secondary px-4 py-3 text-sm text-foreground">Supabase is not configured. You can review the quiver UI, but changes are unavailable.</div> : null}
      {(["board", "wetsuit", "accessory"] as const).map((kind) => {
        const grouped = items.filter((item) => item.kind === kind);
        return <section key={kind} aria-labelledby={`${kind}-title`}>
          <div className="mb-4 flex items-end justify-between gap-4"><div><p className="mb-1 text-xs font-semibold text-primary">{kind === "accessory" ? "Cold water kit" : "Surf kit"}</p><h2 id={`${kind}-title`} className="text-xl font-semibold">{groupCopy[kind].title}</h2></div><Button type="button" size="sm" onClick={() => setEditor({ open: true, kind })} disabled={configurationNotice} className="bg-primary text-primary-foreground hover:bg-primary"><Plus /> Add</Button></div>
          {grouped.length === 0 ? <Card className="border-dashed border-border bg-card text-foreground shadow-none"><CardContent className="flex min-h-36 flex-col items-start justify-center gap-3"><span className="rounded-md border border-border bg-secondary p-2 text-primary"><Waves aria-hidden="true" /></span><p className="max-w-xl text-sm leading-6 text-muted-foreground">{groupCopy[kind].empty}</p></CardContent></Card> : <div className="grid gap-3 lg:grid-cols-2">{grouped.map((item) => <GearCard key={item.id} item={item} onEdit={() => setEditor({ open: true, kind, item })} onDelete={() => setDeleting(item)} />)}</div>}
        </section>;
      })}
      <GearEditor state={editor} onOpenChange={(open) => setEditor({ ...editor, open })} onSubmit={submit} isPending={isPending} />
      <Dialog open={Boolean(deleting)} onOpenChange={(open) => { if (!open) setDeleting(null); }}><DialogContent className="border-border bg-secondary text-foreground"><DialogHeader><DialogTitle>Remove {deleting?.label}?</DialogTitle><DialogDescription className="text-muted-foreground">This removes it from your active quiver. Past session logs keep their history.</DialogDescription></DialogHeader><DialogFooter><DialogClose asChild><Button variant="outline" className="border-border bg-transparent text-foreground hover:bg-secondary hover:text-foreground">Cancel</Button></DialogClose><Button type="button" variant="destructive" onClick={confirmDelete} disabled={isPending}>{isPending ? "Removing" : "Remove gear"}</Button></DialogFooter></DialogContent></Dialog>
    </div>
  );
}

function GearCard({ item, onEdit, onDelete }: { item: QuiverItem; onEdit: () => void; onDelete: () => void }) {
  const details = item.kind === "board" ? [item.boardType ? titleCase(item.boardType) : null, formatLength(item.lengthIn), item.volumeL ? `${item.volumeL} L` : null] : item.kind === "wetsuit" ? [item.wetsuitThicknessMm] : [item.accessoryType ? titleCase(item.accessoryType) : null, item.size];
  return <Card className="border-border bg-secondary text-foreground shadow-none"><CardHeader className="grid-cols-[1fr_auto]"><div><CardTitle>{item.label}</CardTitle><div className="mt-3 flex flex-wrap gap-2">{details.filter(Boolean).map((detail) => <Badge key={detail} variant="outline" className="border-border text-muted-foreground">{detail}</Badge>)}</div></div><div className="flex gap-1"><Button type="button" variant="ghost" size="icon-sm" onClick={onEdit} className="text-muted-foreground hover:bg-secondary hover:text-foreground"><Pencil /><span className="sr-only">Edit {item.label}</span></Button><Button type="button" variant="ghost" size="icon-sm" onClick={onDelete} className="text-foreground hover:bg-secondary hover:text-foreground"><Trash2 /><span className="sr-only">Delete {item.label}</span></Button></div></CardHeader>{item.notes ? <CardContent><p className="text-sm leading-6 text-muted-foreground">{item.notes}</p></CardContent> : null}</Card>;
}

function GearEditor({ state, onOpenChange, onSubmit, isPending }: { state: { open: boolean; kind: Kind; item?: QuiverItem }; onOpenChange: (open: boolean) => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void; isPending: boolean }) {
  const item = state.item;
  const inputClass = "h-11 border-border bg-background text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-ring/30";
  return (
    <Dialog open={state.open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto border-border bg-secondary text-foreground">
        <form onSubmit={onSubmit}>
          <DialogHeader><DialogTitle>{item ? "Edit" : "Add"} {state.kind}</DialogTitle><DialogDescription className="text-muted-foreground">Keep the details practical. Scope uses this list for gear-aware recommendations.</DialogDescription></DialogHeader>
          <div className="my-6 space-y-5">
            {state.kind !== "accessory" ? <div className="space-y-2"><Label htmlFor="gear-label">Label</Label><Input id="gear-label" name="label" defaultValue={item?.label} placeholder={state.kind === "board" ? "Everyday board" : "Cold-water suit"} required className={inputClass} /></div> : null}
            {state.kind === "board" ? <>
              <div className="space-y-2"><Label htmlFor="board-type">Board type</Label><Select name="boardType" defaultValue={item?.boardType ?? "shortboard"}><SelectTrigger id="board-type" className={inputClass}><SelectValue /></SelectTrigger><SelectContent className="border-border bg-secondary text-foreground">{boardTypes.map((type) => <SelectItem key={type} value={type} className="focus:bg-secondary focus:text-foreground">{titleCase(type)}</SelectItem>)}</SelectContent></Select></div>
              <div className="grid gap-4 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="board-length">Length</Label><Input id="board-length" name="length" defaultValue={formatLength(item?.lengthIn)} placeholder={'6\'2"'} required className={inputClass} /><p className="text-xs text-muted-foreground">Use feet and inches, for example 6&apos;2&quot;.</p></div><div className="space-y-2"><Label htmlFor="board-volume">Volume (L)</Label><Input id="board-volume" name="volumeL" type="number" min="1" max="200" step="0.1" defaultValue={item?.volumeL} placeholder="Optional" className={inputClass} /></div></div>
              <div className="space-y-2"><Label htmlFor="board-notes">Notes</Label><textarea id="board-notes" name="notes" defaultValue={item?.notes} maxLength={500} rows={4} className="w-full resize-y rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/30" placeholder="Optional setup notes" /></div>
            </> : null}
            {state.kind === "wetsuit" ? <div className="space-y-2"><Label htmlFor="thickness">Thickness</Label><Input id="thickness" name="thickness" defaultValue={item?.wetsuitThicknessMm} placeholder="4/3" required className={inputClass} /></div> : null}
            {state.kind === "accessory" ? <div className="grid gap-4 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="accessory-type">Type</Label><Select name="accessoryType" defaultValue={item?.accessoryType ?? "boots"}><SelectTrigger id="accessory-type" className={inputClass}><SelectValue /></SelectTrigger><SelectContent className="border-border bg-secondary text-foreground">{accessoryTypes.map((type) => <SelectItem key={type} value={type} className="focus:bg-secondary focus:text-foreground">{titleCase(type)}</SelectItem>)}</SelectContent></Select></div><div className="space-y-2"><Label htmlFor="accessory-size">Size</Label><Input id="accessory-size" name="size" defaultValue={item?.size} required className={inputClass} /></div></div> : null}
          </div>
          <DialogFooter><DialogClose asChild><Button type="button" variant="outline" className="border-border bg-transparent text-foreground hover:bg-secondary hover:text-foreground">Cancel</Button></DialogClose><Button type="submit" disabled={isPending} className="bg-primary text-primary-foreground hover:bg-primary">{isPending ? "Saving" : "Save gear"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

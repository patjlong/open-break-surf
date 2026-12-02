"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { deleteSession } from "@/lib/user/actions";

export function DeleteSessionButton({ sessionId, disabled = false }: { sessionId: string; disabled?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  function remove() {
    startTransition(async () => {
      const result = await deleteSession(sessionId);
      if (!result.ok) {
        toast.error(result.error ?? "Could not delete that session.");
        return;
      }
      toast.success("Session deleted.");
      setOpen(false);
      router.push("/app/sessions");
      router.refresh();
    });
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button type="button" variant="outline" disabled={disabled} className="border-border bg-transparent text-foreground hover:bg-secondary hover:text-foreground"><Trash2 />Delete session</Button></DialogTrigger>
      <DialogContent className="border-border bg-card text-foreground">
        <DialogHeader><DialogTitle>Delete this session?</DialogTitle><DialogDescription className="leading-6 text-muted-foreground">The session and every attached voice memo will be permanently deleted.</DialogDescription></DialogHeader>
        <DialogFooter><DialogClose asChild><Button type="button" variant="ghost" className="text-muted-foreground hover:bg-secondary hover:text-foreground">Keep session</Button></DialogClose><Button type="button" variant="destructive" onClick={remove} disabled={isPending}>{isPending ? "Deleting" : "Delete session"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

"use client";

import { RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { requestTranscription } from "@/lib/user/actions";

export function RetryTranscriptionButton({ memoId }: { memoId: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function retry() {
    startTransition(async () => {
      const result = await requestTranscription(memoId);
      if (!result.ok) {
        toast.error(result.error ?? "Transcription could not be restarted.");
        return;
      }
      toast.success("Transcription restarted.");
      router.refresh();
    });
  }

  return (
    <Button type="button" size="sm" variant="outline" onClick={retry} disabled={isPending}>
      <RotateCcw aria-hidden="true" />
      {isPending ? "Retrying" : "Retry transcription"}
    </Button>
  );
}
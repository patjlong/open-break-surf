"use client";

import { CircleStop, Mic, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { createVoiceMemo, requestTranscription } from "@/lib/user/actions";

const MAX_SECONDS = 5 * 60;
type RecorderState = "checking" | "ready" | "recording" | "uploading" | "unsupported" | "denied" | "quota" | "error";

function clock(seconds: number): string {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, "0");
  const remainder = Math.floor(seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${remainder}`;
}

export function Recorder({ sessionId, configurationNotice = false }: { sessionId: string; configurationNotice?: boolean }) {
  const router = useRouter();
  const [state, setState] = useState<RecorderState>("checking");
  const [elapsed, setElapsed] = useState(0);
  const [isPending, startTransition] = useTransition();
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedRef = useRef(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const limitRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const supportCheck = setTimeout(() => {
      if (configurationNotice) setState("ready");
      else if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") setState("unsupported");
      else setState("ready");
    }, 0);
    return () => {
      clearTimeout(supportCheck);
      if (intervalRef.current) clearInterval(intervalRef.current);
      if (limitRef.current) clearTimeout(limitRef.current);
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, [configurationNotice]);

  function clearRecordingResources() {
    if (intervalRef.current) clearInterval(intervalRef.current);
    if (limitRef.current) clearTimeout(limitRef.current);
    intervalRef.current = null;
    limitRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }

  async function upload(blob: Blob, durationSec: number) {
    setState("uploading");
    // Manual local-Supabase check: record, stop, confirm the private object and memo row,
    // then confirm the status advances after the transcription action returns.
    const memo = await createVoiceMemo(sessionId, Math.max(1, Math.round(durationSec)));
    if (!memo.ok || !memo.data) {
      setState("error");
      toast.error(memo.error ?? "Could not create that voice memo.");
      return;
    }
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      setState("error");
      toast.error("Voice uploads need a Supabase connection.");
      return;
    }
    const supabase = createClient();
    const result = await supabase.storage.from("voice-memos").upload(memo.data.storagePath, blob, {
      contentType: blob.type || "audio/webm",
      upsert: false,
    });
    if (result.error) {
      setState("error");
      toast.error("The recording could not be uploaded. Please try again.");
      return;
    }
    const transcription = await requestTranscription(memo.data.memoId);
    if (!transcription.ok) {
      const quotaExceeded = transcription.error?.toLowerCase().includes("allowance") || transcription.error?.toLowerCase().includes("quota");
      setState(quotaExceeded ? "quota" : "error");
      toast.error(quotaExceeded ? "You've used your 10 minutes of transcription this month" : (transcription.error ?? "The memo uploaded, but transcription could not start."));
      router.refresh();
      return;
    }
    setState("ready");
    setElapsed(0);
    toast.success("Voice memo uploaded.");
    router.refresh();
  }

  async function start() {
    if (configurationNotice) {
      toast.error("Voice recording needs a Supabase connection.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferred = "audio/webm;codecs=opus";
      const mimeType = MediaRecorder.isTypeSupported(preferred) ? preferred : "audio/webm";
      const recorder = new MediaRecorder(stream, MediaRecorder.isTypeSupported(mimeType) ? { mimeType } : undefined);
      streamRef.current = stream;
      recorderRef.current = recorder;
      chunksRef.current = [];
      recorder.ondataavailable = (event) => { if (event.data.size > 0) chunksRef.current.push(event.data); };
      recorder.onstop = () => {
        const durationSec = Math.min(MAX_SECONDS, (Date.now() - startedRef.current) / 1000);
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        clearRecordingResources();
        startTransition(() => upload(blob, durationSec));
      };
      recorder.start(1000);
      startedRef.current = Date.now();
      setElapsed(0);
      setState("recording");
      intervalRef.current = setInterval(() => setElapsed(Math.min(MAX_SECONDS, (Date.now() - startedRef.current) / 1000)), 250);
      limitRef.current = setTimeout(() => recorder.state === "recording" && recorder.stop(), MAX_SECONDS * 1000);
    } catch (error) {
      const denied = error instanceof DOMException && (error.name === "NotAllowedError" || error.name === "SecurityError");
      setState(denied ? "denied" : "error");
      toast.error(denied ? "Microphone access was blocked. Allow access in your browser settings and try again." : "The microphone could not be started.");
    }
  }

  function stop() {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  }

  const busy = state === "uploading" || isPending;
  return (
    <div className="rounded-xl border border-border bg-background p-5 sm:p-6" aria-live="polite">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-mono text-xs font-semibold text-primary">Private voice memo</p>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">Record up to 5 minutes. Audio stays private to your account.</p>
        </div>
        {state === "recording" ? <div className="font-mono text-3xl font-semibold tabular-nums text-foreground">{clock(elapsed)}</div> : null}
      </div>
      <div className="mt-5">
        {state === "recording" ? <Button type="button" onClick={stop} className="h-11 bg-secondary text-primary-foreground hover:bg-secondary focus-visible:ring-ring"><CircleStop />Stop recording</Button> : null}
        {(state === "ready" || state === "checking") ? <Button type="button" onClick={start} disabled={state === "checking" || configurationNotice} className="h-11 bg-primary text-primary-foreground hover:bg-primary focus-visible:ring-ring"><Mic />Start recording</Button> : null}
        {busy ? <div className="flex items-center gap-3 text-sm text-muted-foreground"><span className="size-2 animate-pulse rounded-full bg-primary" />Uploading and requesting transcription...</div> : null}
        {state === "unsupported" ? <p role="status" className="text-sm leading-6 text-foreground">This browser cannot record WebM audio. Try current Chrome, Edge, or Firefox.</p> : null}
        {state === "denied" ? <div className="space-y-3"><p className="text-sm leading-6 text-foreground">Microphone access is blocked. Allow it in your browser settings, then retry.</p><Button type="button" variant="outline" onClick={() => { setState("ready"); void start(); }} className="border-border bg-transparent text-foreground hover:bg-secondary"><RotateCcw />Try again</Button></div> : null}
        {state === "quota" ? <p role="status" className="text-sm leading-6 text-foreground">You&apos;ve used your 10 minutes of transcription this month. The audio memo is still saved.</p> : null}
        {state === "error" ? <div className="space-y-3"><p className="text-sm leading-6 text-foreground">The last step did not finish. Check the memo list, then try another recording if needed.</p><Button type="button" variant="outline" onClick={() => setState("ready")} className="border-border bg-transparent text-foreground hover:bg-secondary">Reset recorder</Button></div> : null}
      </div>
    </div>
  );
}


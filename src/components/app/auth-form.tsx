"use client";

import { ArrowRight, Mail } from "lucide-react";
import { useRouter } from "next/navigation";
import { FormEvent, useState, useTransition } from "react";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createClient } from "@/lib/supabase/client";

const credentialsSchema = z.object({ email: z.email("Enter a valid email address."), password: z.string().min(8, "Password must be at least 8 characters.") });
const emailSchema = z.email("Enter a valid email address.");
type AuthMode = "login" | "signup";

export function AuthForm({ nextPath, initialError }: { nextPath: string; initialError?: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("login");
  const [message, setMessage] = useState<string | null>(initialError ?? null);
  const [messageKind, setMessageKind] = useState<"error" | "success">(initialError ? "error" : "success");
  const [isPending, startTransition] = useTransition();
  const configured = () => Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

  function submitCredentials(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const parsed = credentialsSchema.safeParse({ email: form.get("email"), password: form.get("password") });
    if (!parsed.success) { setMessageKind("error"); setMessage(parsed.error.issues[0]?.message ?? "Check your details and try again."); return; }
    startTransition(async () => {
      setMessage(null);
      if (!configured()) { setMessageKind("error"); setMessage("Authentication is not configured for this build."); return; }
      const supabase = createClient();
      const result = mode === "login"
        ? await supabase.auth.signInWithPassword(parsed.data)
        : await supabase.auth.signUp({ ...parsed.data, options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}` } });
      if (result.error) { setMessageKind("error"); setMessage(result.error.message); return; }
      if (mode === "signup" && !result.data.session) { setMessageKind("success"); setMessage("Check your inbox to confirm your account, then come back to sign in."); return; }
      router.replace(nextPath); router.refresh();
    });
  }

  function sendMagicLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = emailSchema.safeParse(new FormData(event.currentTarget).get("magicEmail"));
    if (!email.success) { setMessageKind("error"); setMessage(email.error.issues[0]?.message ?? "Enter a valid email address."); return; }
    startTransition(async () => {
      setMessage(null);
      if (!configured()) { setMessageKind("error"); setMessage("Authentication is not configured for this build."); return; }
      const { error } = await createClient().auth.signInWithOtp({ email: email.data, options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}` } });
      if (error) { setMessageKind("error"); setMessage(error.message); return; }
      setMessageKind("success"); setMessage("Magic link sent. Check your inbox to continue.");
    });
  }

  const inputClass = "h-11 border-border bg-background text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-ring/30";
  return (
    <Card className="w-full border-border bg-secondary text-foreground shadow-2xl shadow-background/20">
      <CardHeader className="gap-3 px-5 sm:px-7">
        <div className="flex w-fit rounded-md border border-border bg-background p-1" aria-label="Authentication mode">
          {(["login", "signup"] as const).map((value) => <button type="button" key={value} onClick={() => { setMode(value); setMessage(null); }} className={`rounded px-3 py-1.5 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring ${mode === value ? "bg-secondary text-primary" : "text-muted-foreground"}`} aria-pressed={mode === value}>{value === "login" ? "Sign in" : "Create account"}</button>)}
        </div>
        <CardTitle className="text-2xl font-semibold tracking-tight">{mode === "login" ? "Welcome back" : "Start your logbook"}</CardTitle>
        <CardDescription className="leading-6 text-muted-foreground">{mode === "login" ? "Your settings, sessions, and quiver are waiting." : "Create a private account for forecasts tuned to how you surf."}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6 px-5 sm:px-7">
        {message ? <div role={messageKind === "error" ? "alert" : "status"} className={`rounded-md border px-3 py-2.5 text-sm leading-5 ${messageKind === "error" ? "border-border bg-secondary text-foreground" : "border-border bg-secondary text-muted-foreground"}`}>{message}</div> : null}
        <form onSubmit={submitCredentials} className="space-y-4">
          <div className="space-y-2"><Label htmlFor="email" className="text-foreground">Email</Label><Input id="email" name="email" type="email" autoComplete="email" required className={inputClass} /></div>
          <div className="space-y-2"><Label htmlFor="password" className="text-foreground">Password</Label><Input id="password" name="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={8} required className={inputClass} /></div>
          <Button type="submit" disabled={isPending} className="h-11 w-full bg-primary text-primary-foreground hover:bg-primary focus-visible:ring-ring">{isPending ? "Working" : mode === "login" ? "Sign in" : "Create account"}{!isPending ? <ArrowRight aria-hidden="true" /> : null}</Button>
        </form>
        <div className="flex items-center gap-3" aria-hidden="true"><span className="h-px flex-1 bg-secondary" /><span className="text-xs font-medium text-muted-foreground">or</span><span className="h-px flex-1 bg-secondary" /></div>
        <form onSubmit={sendMagicLink} className="space-y-3">
          <Label htmlFor="magicEmail" className="text-foreground">Continue without a password</Label>
          <div className="flex flex-col gap-2 sm:flex-row"><Input id="magicEmail" name="magicEmail" type="email" autoComplete="email" placeholder="you@example.com" required className={inputClass} /><Button type="submit" variant="outline" disabled={isPending} className="h-11 border-border bg-transparent text-foreground hover:bg-secondary hover:text-foreground focus-visible:ring-ring"><Mail aria-hidden="true" /> Send link</Button></div>
        </form>
      </CardContent>
    </Card>
  );
}

"use client";

import { Toaster } from "@/components/ui/sonner";

export function AppToaster() {
  return <Toaster theme="dark" position="top-right" toastOptions={{ classNames: { toast: "!border-border !bg-card !text-foreground", description: "!text-muted-foreground" } }} />;
}

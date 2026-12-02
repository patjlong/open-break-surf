import { evaluateAlertsAfterIngest } from "@/lib/alerts/evaluate";

export type PostIngestHook = (context: { now: Date; refreshed: string[] }) => Promise<void>;
export const postIngestHooks: PostIngestHook[] = [evaluateAlertsAfterIngest];
export async function runPostIngestHooks(context: { now: Date; refreshed: string[] }): Promise<void> {
  await Promise.allSettled(postIngestHooks.map((hook) => hook(context)));
}


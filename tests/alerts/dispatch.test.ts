import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import webPush from "web-push";
import { dispatchEmail, dispatchPush } from "@/lib/alerts/dispatch";

vi.mock("web-push", () => ({ default: { setVapidDetails: vi.fn(), sendNotification: vi.fn() } }));

class PushQuery implements PromiseLike<{ data: unknown; error: null }> {
  constructor(private db: PushDb, private table: string, private deleting = false) {}
  select() { return this; }
  delete() { return new PushQuery(this.db, this.table, true); }
  eq(column: string, value: unknown) {
    if (this.deleting && column === "id") this.db.deleted.push(String(value));
    return this;
  }
  then<TResult1 = { data: unknown; error: null }, TResult2 = never>(onfulfilled?: ((value: { data: unknown; error: null }) => TResult1 | PromiseLike<TResult1>) | null, onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null): PromiseLike<TResult1 | TResult2> {
    const data = this.deleting ? null : this.db.subscriptions;
    return Promise.resolve({ data, error: null }).then(onfulfilled, onrejected);
  }
}
class PushDb {
  subscriptions = [{ id: "sub-dead", endpoint: "https://push.example/dead", p256dh: "key", auth: "auth" }];
  deleted: string[] = [];
  from(table: string) { return new PushQuery(this, table); }
  client(): SupabaseClient { return this as unknown as SupabaseClient; }
}

const message = { title: "Surf alert", body: "Conditions match.", url: "/app/spot/first-street-jetty" };

describe("alert dispatch", () => {
  beforeEach(() => {
    vi.stubEnv("VAPID_PUBLIC_KEY", "public");
    vi.stubEnv("VAPID_PRIVATE_KEY", "private");
    vi.stubEnv("VAPID_SUBJECT", "mailto:alerts@example.com");
    vi.mocked(webPush.sendNotification).mockReset();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("prunes a subscription when web-push returns 410", async () => {
    const db = new PushDb();
    vi.mocked(webPush.sendNotification).mockRejectedValue({ statusCode: 410 });
    const result = await dispatchPush(db.client(), "user-1", message);
    expect(result).toEqual({ attempted: 1, sent: 0, pruned: 1 });
    expect(db.deleted).toEqual(["sub-dead"]);
  });

  it("posts email through the Resend REST API", async () => {
    vi.stubEnv("RESEND_API_KEY", "resend-key");
    vi.stubEnv("ALERT_FROM_EMAIL", "alerts@example.com");
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 202 }));
    await expect(dispatchEmail("surfer@example.com", message)).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.resend.com/emails");
  });
});
import { beforeEach, describe, expect, it, vi } from "vitest";

import { mockBundle } from "@/lib/forecast/mock";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  getSpotBundle: vi.fn(),
  getProvider: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("@/lib/forecast/bundle", () => ({ getSpotBundle: mocks.getSpotBundle }));
vi.mock("@/lib/transcribe/provider", () => ({ getTranscriptionProvider: mocks.getProvider }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

import {
  createSession,
  requestTranscription,
  updateSettings,
  upsertQuiverItem,
} from "@/lib/user/actions";

interface QueryResult {
  data: unknown;
  error: unknown;
}

interface QueryCall {
  table: string;
  operation: string;
  payload?: unknown;
}

function signedInClient(responses: Record<string, QueryResult[]>) {
  const calls: QueryCall[] = [];
  const resolve = (table: string, operation: string, payload?: unknown): QueryResult => {
    calls.push({ table, operation, payload });
    return responses[table + ":" + operation]?.shift() ?? { data: null, error: null };
  };

  function query(table: string) {
    let operation = "select";
    let payload: unknown;
    const chain = {
      select() { return chain; },
      insert(value: unknown) { operation = "insert"; payload = value; return chain; },
      update(value: unknown) { operation = "update"; payload = value; return chain; },
      delete() { operation = "delete"; return chain; },
      eq() { return chain; },
      in() { return chain; },
      gte() { return chain; },
      lt() { return chain; },
      single() { return Promise.resolve(resolve(table, operation, payload)); },
      maybeSingle() { return Promise.resolve(resolve(table, operation, payload)); },
      then(onFulfilled: (value: QueryResult) => unknown) {
        return Promise.resolve(resolve(table, operation, payload)).then(onFulfilled);
      },
    };
    return chain;
  }

  const client = {
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: { user: { id: "11111111-1111-4111-8111-111111111111" } },
        error: null,
      }),
    },
    from: vi.fn((table: string) => query(table)),
    storage: {
      from: vi.fn(() => ({
        download: vi.fn().mockResolvedValue({ data: new Blob(["audio"]), error: null }),
      })),
    },
  };
  return { client, calls };
}

describe("user-data server actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.TRANSCRIBE_QUOTA_MIN_PER_MONTH = "10";
    mocks.getProvider.mockReturnValue({ name: "openai", transcribe: vi.fn() });
  });

  it("returns Not signed in before validating or querying", async () => {
    const from = vi.fn();
    mocks.createClient.mockResolvedValue({
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: null }, error: null }) },
      from,
    });

    const result = await upsertQuiverItem({ kind: "board", label: "" });

    expect(result).toEqual({ ok: false, error: "Not signed in" });
    expect(from).not.toHaveBeenCalled();
  });

  it.each([
    { swell: -1, wind: 1, tide: 1 },
    { swell: Number.NaN, wind: 1, tide: 1 },
  ])("rejects invalid Scope weights before writing: %o", async (scopeWeights) => {
    const { client } = signedInClient({});
    mocks.createClient.mockResolvedValue(client);

    const result = await updateSettings({ scopeWeights });

    expect(result.ok).toBe(false);
    expect(client.from).not.toHaveBeenCalled();
  });

  it("stores a trimmed session snapshot with Scope score and engine version", async () => {
    const bundle = mockBundle("first-street-jetty");
    mocks.getSpotBundle.mockResolvedValue(bundle);
    const { client, calls } = signedInClient({
      "spots:select": [{ data: { id: "22222222-2222-4222-8222-222222222222" }, error: null }],
      "profiles:select": [{ data: { skill_level: "intermediate" }, error: null }],
      "user_settings:select": [{ data: { scope_weights: { swell: 0.5, wind: 0.3, tide: 0.2 } }, error: null }],
      "sessions:insert": [{ data: { id: "33333333-3333-4333-8333-333333333333" }, error: null }],
    });
    mocks.createClient.mockResolvedValue(client);

    const result = await createSession({
      spotSlug: "first-street-jetty",
      startedAt: bundle.hourly[0].time,
    });

    expect(result.ok).toBe(true);
    const insert = calls.find((call) => call.table === "sessions" && call.operation === "insert");
    const payload = insert?.payload as {
      conditions_snapshot: {
        bundleSummary: { hourly?: unknown; hour: unknown; provenance: unknown[] };
        scope: { score: number; engineVersion: string };
      };
    };
    expect(payload.conditions_snapshot.scope.score).toEqual(expect.any(Number));
    expect(payload.conditions_snapshot.scope.engineVersion).toBe("scope-v1.0");
    expect(payload.conditions_snapshot.bundleSummary.hour).toBeTruthy();
    expect(payload.conditions_snapshot.bundleSummary.hourly).toBeUndefined();
    expect(payload.conditions_snapshot.bundleSummary.provenance).toHaveLength(3);
  });

  it("marks a two-minute memo quota_exceeded when 9:59 is already used", async () => {
    const { client, calls } = signedInClient({
      "voice_memos:select": [
        {
          data: {
            id: "44444444-4444-4444-8444-444444444444",
            storage_path: "user/memo.webm",
            duration_sec: 120,
            status: "uploaded",
          },
          error: null,
        },
        { data: [{ duration_sec: 599 }], error: null },
      ],
      "voice_memos:update": [{ data: null, error: null }],
    });
    mocks.createClient.mockResolvedValue(client);

    const result = await requestTranscription("44444444-4444-4444-8444-444444444444");

    expect(result.ok).toBe(false);
    expect(result.error).toContain("monthly transcription allowance");
    expect(calls).toContainEqual({
      table: "voice_memos",
      operation: "update",
      payload: { status: "quota_exceeded" },
    });
    expect(mocks.getProvider().transcribe).not.toHaveBeenCalled();
  });
});

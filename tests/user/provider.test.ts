import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { getTranscriptionProvider } from "@/lib/transcribe/provider";

describe("transcription provider", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.OPENAI_API_KEY;
    delete process.env.TRANSCRIBE_PROVIDER;
  });

  it("defaults to disabled", async () => {
    const provider = getTranscriptionProvider();

    expect(provider.name).toBe("disabled");
    await expect(provider.transcribe(new Blob(), "memo.webm")).rejects.toThrow("disabled");
  });

  it("validates and returns an OpenAI transcript", async () => {
    process.env.TRANSCRIBE_PROVIDER = "openai";
    process.env.OPENAI_API_KEY = "test-key";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ text: "Clean transcript" }),
      { status: 200, headers: { "content-type": "application/json" } },
    )));

    const transcript = await getTranscriptionProvider()
      .transcribe(new Blob(["audio"], { type: "audio/webm" }), "memo.webm");

    expect(transcript).toBe("Clean transcript");
  });

  it("rejects a corrupted OpenAI payload", async () => {
    process.env.TRANSCRIBE_PROVIDER = "openai";
    process.env.OPENAI_API_KEY = "test-key";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ unexpected: true }),
      { status: 200, headers: { "content-type": "application/json" } },
    )));

    await expect(getTranscriptionProvider().transcribe(new Blob(), "memo.webm"))
      .rejects.toThrow("invalid transcription response");
  });
});

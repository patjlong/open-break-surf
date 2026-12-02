import "server-only";

import { z } from "zod";

export type TranscribeProviderName = "openai" | "disabled";

export interface TranscriptionProvider {
  name: TranscribeProviderName;
  transcribe(audio: Blob, filename: string): Promise<string>;
}

const openAiResponseSchema = z.object({ text: z.string() });

const disabledProvider: TranscriptionProvider = {
  name: "disabled",
  async transcribe() {
    throw new Error("Voice memo transcription is disabled.");
  },
};

const openAiProvider: TranscriptionProvider = {
  name: "openai",
  async transcribe(audio, filename) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) throw new Error("OPENAI_API_KEY is not configured.");
    const form = new FormData();
    form.append("model", "whisper-1");
    form.append("file", audio, filename);
    const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: "Bearer " + apiKey },
      body: form,
    });
    if (!response.ok) {
      throw new Error("OpenAI transcription failed with status " + response.status + ".");
    }
    const parsed = openAiResponseSchema.safeParse(await response.json());
    if (!parsed.success) throw new Error("OpenAI returned an invalid transcription response.");
    return parsed.data.text;
  },
};

export function getTranscriptionProvider(): TranscriptionProvider {
  return process.env.TRANSCRIBE_PROVIDER === "openai" ? openAiProvider : disabledProvider;
}

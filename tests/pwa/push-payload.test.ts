import { describe, expect, it } from "vitest";
import { parsePushPayload } from "@/sw";

describe("push payload parsing", () => {
  it("returns null when push data contains malformed JSON", () => {
    const malformedData = {
      json(): never {
        throw new SyntaxError("Unexpected token");
      },
    };

    expect(() => parsePushPayload(malformedData)).not.toThrow();
    expect(parsePushPayload(malformedData)).toBeNull();
  });

  it("rejects JSON that does not match the alert payload", () => {
    expect(
      parsePushPayload({ json: () => ({ title: "Missing fields" }) }),
    ).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { recommendGear } from "@/lib/recs/gear";
import type { QuiverItemRow, SessionRow } from "@/lib/recs/types";

function board(id: string, boardType: NonNullable<QuiverItemRow["board_type"]>): QuiverItemRow {
  return { id, kind: "board", label: `${boardType} board`, board_type: boardType, is_active: true };
}

const complete = { waveHeightM: 1.2, periodS: 10, waterTempC: 20, airTempC: 18 };

describe("recommendGear wetsuit rules", () => {
  it.each([
    [24.1, "trunks/rashguard"],
    [24, "spring/2mm"],
    [21, "3/2"],
    [17, "4/3"],
    [12, "5/4 hooded"],
    [9, "6/5 hooded"],
    [8.9, "6/5 hooded"],
  ])("maps %s C to %s", (waterTempC, expected) => {
    const result = recommendGear([board("short", "shortboard")], { ...complete, waterTempC });
    expect(result.wetsuit.recommendation).toBe(expected);
  });

  it("bumps one band warmer when air is below 10 C", () => {
    const result = recommendGear([board("short", "shortboard")], { ...complete, waterTempC: 22, airTempC: 9 });
    expect(result.wetsuit.recommendation).toBe("3/2");
  });

  it("adds cold-water accessories at strict thresholds", () => {
    expect(recommendGear([], { ...complete, waterTempC: 13.9 }).accessories.map((item) => item.type)).toEqual(["boots"]);
    expect(recommendGear([], { ...complete, waterTempC: 11.9 }).accessories.map((item) => item.type)).toEqual(["boots", "gloves"]);
    expect(recommendGear([], { ...complete, waterTempC: 9.9 }).accessories.map((item) => item.type)).toEqual(["boots", "gloves", "hood"]);
  });

  it.each([
    [14, []],
    [12, ["boots"]],
    [10, ["boots", "gloves"]],
  ])("does not add the accessory whose exclusive boundary is %s C", (waterTempC, expected) => {
    expect(recommendGear([], { ...complete, waterTempC }).accessories.map((item) => item.type)).toEqual(expected);
  });

  it("does not bump the wetsuit band when air is exactly 10 C", () => {
    const result = recommendGear([board("short", "shortboard")], { ...complete, waterTempC: 22, airTempC: 10 });
    expect(result.wetsuit.recommendation).toBe("spring/2mm");
  });
});

describe("recommendGear board rules", () => {
  it("prefers an owned direct-fit board", () => {
    const result = recommendGear([board("long", "longboard"), board("short", "shortboard")], complete);
    expect(result.board.item?.id).toBe("short");
    expect(result.board.isCompromise).toBe(false);
    expect(result.confidence).toBe("high");
  });

  it("uses the closest owned board and explains a compromise", () => {
    const result = recommendGear([board("fish", "fish")], complete);
    expect(result.board.item?.id).toBe("fish");
    expect(result.board.isCompromise).toBe(true);
    expect(result.board.reason).toMatch(/compromise/);
    expect(result.confidence).toBe("medium");
  });

  it("prefers a board with strong feedback from a similar session", () => {
    const history: SessionRow[] = [{
      id: "session",
      board_id: "fish",
      rec_accurate: 5,
      conditions_snapshot: {
        bundleSummary: { hour: { waveHeightM: 1.22, wavePeriodS: 10 } },
      },
    }];
    const result = recommendGear([board("short", "shortboard"), board("fish", "fish")], complete, history);
    expect(result.board.item?.id).toBe("fish");
    expect(result.board.reason).toMatch(/feedback/);
  });

  it("does not use feedback from dissimilar conditions", () => {
    const history: SessionRow[] = [{
      id: "session",
      board_id: "fish",
      rec_accurate: 5,
      conditions_snapshot: { bundleSummary: { hour: { waveHeightM: 3.5, wavePeriodS: 4 } } },
    }];
    const result = recommendGear([board("short", "shortboard"), board("fish", "fish")], complete, history);
    expect(result.board.item?.id).toBe("short");
  });

  it("downgrades confidence when condition data is missing", () => {
    const result = recommendGear([board("short", "shortboard")], { ...complete, periodS: null });
    expect(result.confidence).toBe("low");
    expect(result.reasons.join(" ")).toMatch(/missing/);
  });

  it("ignores inactive quiver items", () => {
    const inactive = { ...board("short", "shortboard"), is_active: false };
    expect(recommendGear([inactive, board("fish", "fish")], complete).board.item?.id).toBe("fish");
  });
});

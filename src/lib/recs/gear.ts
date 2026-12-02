import { similarityForGearConditions } from "./dejavu";
import type {
  AccessoryRecommendation, AccessoryType, BoardType, GearConditions, GearRec, QuiverItemRow, SessionRow,
} from "./types";

const BOARD_ORDER: BoardType[] = ["groveler", "fish", "soft-top", "funboard", "longboard", "shortboard", "gun"];
const SUIT_BANDS = [
  { minimum: 24, recommendation: "trunks/rashguard", aliases: ["trunks", "rashguard"] },
  { minimum: 21, recommendation: "spring/2mm", aliases: ["spring", "2mm", "2 mm"] },
  { minimum: 17, recommendation: "3/2", aliases: ["3/2"] },
  { minimum: 12, recommendation: "4/3", aliases: ["4/3"] },
  { minimum: 9, recommendation: "5/4 hooded", aliases: ["5/4"] },
  { minimum: -Infinity, recommendation: "6/5 hooded", aliases: ["6/5"] },
] as const;

function finite(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function active(items: QuiverItemRow[]): QuiverItemRow[] {
  return items.filter((item) => item.is_active !== false);
}

function desiredBoards(height: number | null, period: number | null): BoardType[] {
  if (height === null || period === null) return [];
  if (height > 2.5) return ["gun"];
  if (period < 7 || height < 0.65) return ["groveler", "fish", "soft-top"];
  if (height < 1) return ["funboard", "longboard", "fish"];
  if (period >= 8) return ["shortboard"];
  return ["fish", "funboard", "soft-top"];
}

function boardDistance(actual: BoardType, desired: BoardType[]): number {
  const actualIndex = BOARD_ORDER.indexOf(actual);
  return Math.min(...desired.map((type) => Math.abs(actualIndex - BOARD_ORDER.indexOf(type))));
}

function feedbackBoard(
  boards: QuiverItemRow[], sessions: SessionRow[], height: number | null, period: number | null,
): QuiverItemRow | null {
  const candidates = sessions.flatMap((session) => {
    const accuracy = finite(session.rec_accurate);
    if (!session.board_id || accuracy === null || accuracy < 4) return [];
    const item = boards.find((board) => board.id === session.board_id);
    const similarity = similarityForGearConditions(height, period, session);
    return item && similarity !== null && similarity >= 0.75 ? [{ item, similarity, accuracy }] : [];
  });
  candidates.sort((a, b) => b.accuracy - a.accuracy || b.similarity - a.similarity);
  return candidates[0]?.item ?? null;
}

function suitBandIndex(waterTempC: number): number {
  return SUIT_BANDS.findIndex((band) => waterTempC > band.minimum);
}

function accessory(type: AccessoryType, temperature: number, items: QuiverItemRow[]): AccessoryRecommendation {
  const item = items.find((candidate) => candidate.kind === "accessory" && candidate.accessory_type === type) ?? null;
  return {
    type,
    item,
    reason: item
      ? `${item.label} fits the ${temperature.toFixed(1)} C water.`
      : `${type[0].toUpperCase()}${type.slice(1)} are recommended for ${temperature.toFixed(1)} C water.`,
  };
}

export function recommendGear(
  quiver: QuiverItemRow[], conditions: GearConditions, pastSessions: SessionRow[] = [],
): GearRec {
  const usableQuiver = active(quiver);
  const boards = usableQuiver.filter((item) => item.kind === "board" && item.board_type);
  const waveHeightM = finite(conditions.waveHeightM);
  const periodS = finite(conditions.periodS);
  const waterTempC = finite(conditions.waterTempC);
  const airTempC = finite(conditions.airTempC);
  const desired = desiredBoards(waveHeightM, periodS);
  const learned = feedbackBoard(boards, pastSessions, waveHeightM, periodS);
  const direct = boards.find((item) => item.board_type && desired.includes(item.board_type)) ?? null;
  const closest = desired.length && boards.length
    ? [...boards].sort((a, b) => boardDistance(a.board_type!, desired) - boardDistance(b.board_type!, desired))[0]
    : boards[0] ?? null;
  const selectedBoard = learned ?? direct ?? closest;
  const boardIsCompromise = !learned && (!selectedBoard?.board_type || !desired.includes(selectedBoard.board_type));
  const boardReason = learned
    ? `${learned.label} worked well in a similar session based on your feedback.`
    : direct
      ? `${direct.label} is a direct fit for this wave size and period.`
      : selectedBoard
        ? `${selectedBoard.label} is the closest board in your quiver, but it is a compromise for these conditions.`
        : desired.length
          ? `No owned board is available; a ${desired[0]} fits these conditions.`
          : "Wave height or period is missing, so board fit cannot be determined.";

  let suitRecommendation: string | null = null;
  let suitItem: QuiverItemRow | null = null;
  let suitIsCompromise = false;
  let suitReason = "Water temperature is missing, so wetsuit needs cannot be determined.";
  if (waterTempC !== null) {
    let index = suitBandIndex(waterTempC);
    if (airTempC !== null && airTempC < 10) index = Math.min(SUIT_BANDS.length - 1, index + 1);
    const band = SUIT_BANDS[index];
    suitRecommendation = band.recommendation;
    const suits = usableQuiver.filter((item) => item.kind === "wetsuit");
    suitItem = suits.find((item) => band.aliases.some((alias) => item.wetsuit_thickness_mm?.toLowerCase().includes(alias))) ?? null;
    suitIsCompromise = suits.length > 0 && !suitItem;
    suitReason = suitItem
      ? `${suitItem.label} matches the ${band.recommendation} recommendation.`
      : `Use ${band.recommendation} for ${waterTempC.toFixed(1)} C water${airTempC !== null && airTempC < 10 ? " and cold air" : ""}.`;
  }

  const accessories: AccessoryRecommendation[] = [];
  if (waterTempC !== null) {
    if (waterTempC < 14) accessories.push(accessory("boots", waterTempC, usableQuiver));
    if (waterTempC < 12) accessories.push(accessory("gloves", waterTempC, usableQuiver));
    if (waterTempC < 10) accessories.push(accessory("hood", waterTempC, usableQuiver));
  }

  const complete = [waveHeightM, periodS, waterTempC, airTempC].every((value) => value !== null);
  const confidence =
    !complete ? "low" : selectedBoard && !boardIsCompromise && !suitIsCompromise ? "high" : "medium";
  const reasons = [boardReason, suitReason];
  if (!complete) reasons.push("One or more condition readings are missing.");
  return {
    board: { item: selectedBoard, recommendedType: desired[0] ?? null, isCompromise: boardIsCompromise, reason: boardReason },
    wetsuit: { item: suitItem, recommendation: suitRecommendation, isCompromise: suitIsCompromise, reason: suitReason },
    accessories,
    confidence,
    reasons,
  };
}


/**
 * Safety lane. Runs AFTER the composite score and can only cap or annotate,
 * never boost.
 *
 * The VB rule (non-negotiable, from Pat 2026-06-28): in Virginia Beach a red
 * swim flag often means high surf with swimming closed, which is frequently
 * GOOD for experienced surfers - the flag also clears swimmers so surfers get
 * the beach. A swim flag alone NEVER modifies the score. Real hazards (NWS Rip
 * Current Statements, High Surf Advisories, tropical systems, dangerous shore
 * break) drive skill-gated caps, and hazard chips always render for everyone.
 */
import type { Hazard, SurfZoneForecast } from "@/types/forecast";
import type { CapApplied, HazardChip, SkillLevel } from "./types";

const RIP = /rip current/i;
const HIGH_SURF = /high surf/i;
const TROPICAL = /tropical|hurricane|storm surge/i;
const BEACH_HAZ = /beach hazard/i;
const COASTAL_FLOOD = /coastal flood/i;
const SHORE_BREAK = /shore\s?break/i;

interface SafetyInput {
  hazards: Hazard[];
  surfZone: SurfZoneForecast | null;
  skillLevel: SkillLevel;
  /** sustained wind in m/s at the scored hour (storm gate) */
  windSpeedMs: number | null;
  at: Date;
}

export interface SafetyResult {
  chips: HazardChip[];
  cap: CapApplied | null;
}

/** A hazard is active if `at` falls inside its onset/ends window (open ends count). */
function isActive(h: Hazard, at: Date): boolean {
  const t = at.getTime();
  if (h.onset && new Date(h.onset).getTime() > t) return false;
  if (h.ends && new Date(h.ends).getTime() < t) return false;
  return true;
}

function endsPhrase(h: Hazard): string {
  if (!h.ends) return "";
  const ends = new Date(h.ends);
  return ` until ${ends.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/New_York",
  })} ET`;
}

export function applySafety(input: SafetyInput): SafetyResult {
  const { skillLevel, at } = input;
  const active = input.hazards.filter((h) => isActive(h, at));
  const chips: HazardChip[] = [];
  const caps: CapApplied[] = [];

  const hasRip = active.some((h) => RIP.test(h.event));
  const hasHighSurf = active.some((h) => HIGH_SURF.test(h.event));
  const hasTropical = active.some((h) => TROPICAL.test(h.event));

  for (const h of active) {
    const severity: HazardChip["severity"] = TROPICAL.test(h.event)
      ? "danger"
      : RIP.test(h.event) || HIGH_SURF.test(h.event)
        ? "caution"
        : BEACH_HAZ.test(h.event) || COASTAL_FLOOD.test(h.event)
          ? "caution"
          : "info";
    chips.push({
      id: h.id,
      event: h.event,
      message: h.headline ?? `${h.event} in effect${endsPhrase(h)}`,
      severity,
    });
  }

  // SRF-derived chips: high rip risk or dangerous shore break language
  const srf = input.surfZone;
  if (srf) {
    if (srf.ripCurrentRisk === "high" && !hasRip) {
      chips.push({
        id: "srf-rip-high",
        event: "High rip current risk",
        message: "NWS surf zone forecast calls today's rip current risk HIGH.",
        severity: "caution",
      });
    }
    if (SHORE_BREAK.test(srf.rawText) && /dangerous|powerful|strong/i.test(srf.rawText)) {
      chips.push({
        id: "srf-shore-break",
        event: "Dangerous shore break",
        message: "NWS surf zone forecast warns of dangerous shore break conditions.",
        severity: "caution",
      });
    }
  }

  // --- Caps (skill-gated; advanced surfers never capped by rip/high-surf alone) ---
  if (hasTropical) {
    caps.push({
      cap: 25,
      reason: "A tropical system warning is active. Conditions can turn life-threatening fast.",
    });
  }

  if (input.windSpeedMs !== null && input.windSpeedMs > 18) {
    // ~35 kt sustained: storm conditions for everyone
    caps.push({
      cap: 25,
      reason: "Sustained winds above 35 kt - storm conditions, not a surf session.",
    });
  }

  if (skillLevel === "beginner") {
    if (hasRip && hasHighSurf) {
      caps.push({
        cap: 20,
        reason:
          "Capped for your skill level - a Rip Current Statement AND High Surf Advisory are active, not because the waves are bad.",
      });
    } else if (hasRip) {
      caps.push({
        cap: 35,
        reason:
          "Capped at 35 for your skill level - a Rip Current Statement is active, not because the waves are bad.",
      });
    } else if (hasHighSurf) {
      caps.push({
        cap: 30,
        reason:
          "Capped at 30 for your skill level - a High Surf Advisory is active. Experienced surfers may love today; build up to it.",
      });
    } else if (srf?.ripCurrentRisk === "high") {
      caps.push({
        cap: 40,
        reason: "Capped for your skill level - NWS rates today's rip current risk HIGH.",
      });
    }
  } else if (skillLevel === "intermediate" && hasRip) {
    caps.push({
      cap: 55,
      reason:
        "Capped at 55 for your skill level - a Rip Current Statement is active. Know your escape route before paddling out.",
    });
  }
  // advanced: no rip/high-surf caps (the VB red-flag rule). Chips still shown above.

  const cap = caps.length > 0 ? caps.reduce((a, b) => (a.cap <= b.cap ? a : b)) : null;
  return { chips, cap };
}

# Swell Scope scoring (engine scope-v1.0)

The transparent 0-100 surfability score. Every number in the UI can show this breakdown - that transparency IS the product. Engine code: `src/lib/scope/` (pure, deterministic, no I/O, versioned; every persisted score carries `engine_version`).

## Components (each 0-100, weighted composite)

Default weights: swell 0.5, wind 0.3, tide 0.2. Users tune them in settings (normalized server-side); missing components renormalize over what exists.

**Swell** - energy-weighted combined height of primary+secondary partitions (sqrt of sum of squares), mapped through a skill-adjusted trapezoid (meters):
beginner [0.15, 0.3, 0.9, 1.8] · intermediate [0.3, 0.6, 1.5, 2.7] · advanced [0.45, 0.9, 2.4, 4.5]
x period multiplier (<6s: 0.6 windswell, 6-8s: 0.8, 8-11s: 1.0, >11s: 1.05)
x direction alignment (1.0 inside the spot's swell window, cosine falloff outside, floor 0.3).
When buoy 44014 has a fresh (<2h) observation, the now-score blends 40% toward the measured height.

**Wind** - angle relative to the spot's offshore direction: glassy (<4kt) 96 · offshore 4-15kt 92, declining above · cross-shore 70 declining past 8kt · onshore 70/55/35/15 by speed band. Gusts >1.5x sustained subtract up to 10.

**Tide** - trapezoid over the spot's ideal MLLW range with 1 ft shoulders, +5 while rising (VB beach breaks favor the push).

**Gates** - a weighted average can't express "this alone ruins it": swell < 20 caps the total at swell+10 (no waves), wind < 25 caps at wind+10 (blown out).

## Safety lane (after composite; caps or annotates, never boosts)

THE VB RULE: a red swim flag alone NEVER modifies the score - in VB it often means high surf with swimming closed, which is frequently good for experienced surfers. Caution comes from real hazards:

| Trigger | beginner | intermediate | advanced |
|---|---|---|---|
| Rip Current Statement | cap 35 | cap 55 | no cap |
| High Surf Advisory | cap 30 | - | no cap |
| Rip + High Surf | cap 20 | cap 55 | no cap |
| SRF rip risk HIGH (no statement) | cap 40 | - | no cap |
| Tropical/Hurricane warning | cap 25 | cap 25 | cap 25 |
| Sustained wind > 35 kt | cap 25 | cap 25 | cap 25 |

Hazard chips ALWAYS render for everyone (including advanced) with plain-language text and end times. Cap reasons are stated in the explanation ("Capped at 35 for your skill level - a Rip Current Statement is active, not because the waves are bad"). Hazards respect onset/ends windows.

## Confidence (0-100 -> high >=75 / medium 50-74 / low <50)

Start 100, subtract: buoy stale >2h (-10), model stale >3h (-10), NWS alerts stale >1h (-15, "hazard data may be stale"), horizon decay (-3/day past 24h, floor -40), model-vs-buoy disagreement >25% (-15), each degraded source (-5). Reasons render verbatim in the provenance drawer.

## Best windows

Score every hour 7 days out (per-hour safety caps applied - hazard windows never win), find contiguous runs >= threshold (beginner 55, otherwise 60, min 2h), pick top 3 by average score with at most one per ET calendar day.

## Validation path (pre-Pro gate)

`scope_scores` accrues hourly snapshots per spot with components + engine_version. After 2-3 weeks of soft launch, compare against logged session `wave_quality` ratings and publish an honest accuracy note. Stripe stays OFF until then.

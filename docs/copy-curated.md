# Curated copy: local-llama best-of-N winners (2026-07-12)

Curated from nine local `llama3.2:latest` best-of-N runs
(ob-hero-headline, ob-scope-explains, ob-alert-copy, ob-tv-ticker,
ob-empty-states, ob-stale-data, ob-partner-pitch, ob-sources-intro,
ob-quiver-microcopy). Every candidate was re-judged by the
lead against each run's criteria plus house rules (no em dashes, no fabricated
claims, no outcome guarantees, no cringe, placeholders must survive
substitution). Llama self-scores were ignored. Lines the model could not
produce at quality are marked "(lead-written, llama-inspired)".

This file feeds the Wave B packages: U3 (dashboard/spot/charts), U4
(sessions/recorder), U5 (TV mode), and C3.

## Placeholder conventions

Unless a line notes otherwise, substitute:

- `{spot}`: spot name ("1st Street Jetty")
- `{height}`: descriptive or ranged height ("chest-high", "3-4 ft")
- `{period}`: bare seconds number ("9"); templates add the "s"
- `{swell_dir}`: compass direction ("SE")
- `{wind_desc}`: full wind phrase ("light offshore wind")
- `{tide_desc}`: full tide phrase ("incoming mid tide")
- `{window}`: time range ("7 to 9am")
- `{wind}`: full wind phrase, or numeric where a line hardcodes units
- `{age}`: duration phrase ("3 hours"), or numeric where a line hardcodes units
- `{source}`: source name ("Buoy 44014")
- `{board}` / `{suit}`: gear names from the user's quiver ("6'2 Fish", "4/3")

## 1. Hero (marketing page)

Decision: the existing hero in `src/app/(marketing)/page.tsx` stays.
"Your whole surf check. Clear in 15 seconds." is a concrete, testable benefit
(time to clarity) and its subheadline already carries the transparency promise
without repeating the headline. No llama candidate beat that pairing: the
best were vaguer, and a large share were disqualified outright for implying
Open Break sources its forecast FROM Surfline (it does not; Surfline is the
competitor in the brief).

Top 3 alternates, for future A/B use:

1. Headline: "Virginia Beach Breaks Just Got Personal"
   Subheadline: "Your local surf forecast, broken down by the numbers so you know what's coming."
   (llama seed 1090; best of the run: local, punchy, no false claims)
2. Headline: "Know the breaks"
   Subheadline: "Surfline says where it's up, but we'll show you why."
   (llama seed 1020; sharp positioning, but it names a competitor on our own
   hero, so use only in ads or comparison contexts, not the homepage)
3. Headline: "The forecast that shows its work."
   Subheadline: "Swell, wind, and tide for Virginia Beach, with every number traced to the buoy, model, or station it came from."
   (lead-written, llama-inspired)

## 2. Scope explanation templates (top 5, for U3 spot pages)

1. "When it's {height} {period} {swell_dir}, expect {wind_desc}; catch the best waves during {tide_desc} in a {window} window."
   (llama seed 1078; only candidate using all six placeholders cleanly. Note:
   pass `{period}` WITH the suffix here, e.g. "9s")
2. "{height}ft {period}s of {swell_dir} waves; {wind_desc}, {tide_desc} - ride them best during the {window}."
   (llama seed 1012. Note: `{height}` bare numeric, `{window}` a named window
   like "morning push" so "during the" reads correctly)
3. "{height} feet {period}s {swell_dir} swell meets {wind_desc}; {tide_desc} - best time to hit the waves during {window}."
   (llama seed 1096. Note: `{height}` bare numeric range like "3-4")
4. "{height} {swell_dir} swell at {period}s meets {wind_desc}; {tide_desc} - best window {window}."
   (lead-written, llama-inspired)
5. "Solid {height} {swell_dir} lines every {period}s with {wind_desc}; {tide_desc}, so aim for {window}."
   (lead-written, llama-inspired)

Run verdict: most candidates broke on substitution ("Chest-high {height}s")
or hardcoded conditions that can contradict the placeholder values ("choppy",
"low tide"). Three survived.

## 3. Alert push notifications (top 5 title/body pairs)

All five are lead-written (llama-inspired). The llama run failed across the
board: it repeatedly misread a good-surf alert as a hazard evacuation warning
("seek shelter", "get out of the water NOW"), hardcoded fake numbers, or blew
the character limits. Titles stay under 40 chars with the longest current
spot name; bodies stay under 110.

1. Title: "{spot} is going off"
   Body: "{height} waves with {wind}. Best window {window}. Worth rearranging your morning."
2. Title: "Window opening at {spot}"
   Body: "{height} and {wind} lining up. Looks best {window}. Go get it."
3. Title: "Your {spot} alert just fired"
   Body: "The conditions you watch for are here: {height}, {wind}. Window {window}. Numbers are in the app."
4. Title: "Green light at {spot}"
   Body: "{height} surf, {wind}, holding through {window}. This is the one to move things for."
5. Title: "{spot}: swell has arrived"
   Body: "Now reading {height} with {wind}. The {window} window is the call."

## 4. TV ticker lines (top 8, for U5 TV mode)

1. "{spot} - {height}ft @ {wind}kts, let's ride!"
   (llama seed 1087. Note: bare numeric height and wind)
2. "{spot} Surf's Up! {height}ft, {wind}mph"
   (llama seed 1001. Note: bare numeric height and wind)
3. "Catch the Stoke! {spot} | {height}ft @ {wind}mph"
   (llama seed 1008. Note: bare numeric height and wind)
4. "Now at {spot}: {height} @ {wind}. You know what to do."
   (lead-written, llama-inspired)
5. "{spot} check: {height}, wind {wind}. The ocean is open."
   (lead-written, llama-inspired)
6. "Live from {spot}: {height} surf, {wind}. Boards are inside."
   (lead-written, llama-inspired; shop tie-in)
7. "{spot} right now: {height}, {wind}. Ask us about the window."
   (lead-written, llama-inspired; shop tie-in)
8. "Fresh numbers from {spot}: {height} at {wind}."
   (lead-written, llama-inspired)

Run verdict: heavy duplication of one "Surf's Up!" pattern, plus many lines
that fabricated numbers ("6ft", "8ft chest high") or units ("{wind}%") inside
what should be templates. A handful were broadcast-clean.

## 5. Deja Vu empty state (top 2, for U4)

Both lead-written (llama-inspired). The run's candidates leaned on buzzwords
("Unlock", "personalized journey"), promised improvement outcomes, or
referenced past sessions the zero-state user does not have.

1. "Deja Vu compares today's forecast to days you've actually surfed. Log your first session and this screen starts working for you."
2. "No sessions yet. Log one after your next surf and Deja Vu will tell you when the ocean serves it up again."

## 6. Stale-data messages (top 3)

1. "{source} last reported {age} ago. Confidence is lowered until fresh data arrives."
   (lead-written, llama-inspired; ties directly to the Scope confidence lane)
2. "Last update from {source}: {age} hours ago. Trust in forecast may be impacted."
   (llama seed 1017. Note: `{age}` bare numeric hours)
3. "Waiting on {source}. Its last reading is {age} old, so lean on the other sources."
   (lead-written, llama-inspired)

## 7. Partner pitch paragraph (top 2, for C3 / partners page)

The strongest llama run of the nine; both winners are verbatim.

1. "Hey, I know how crucial surf conditions are for your customers. Our broadcast-quality TV display shows live surf conditions and local webcams, right on any screen with a browser at [public URL]. We give you all source attribution, so you can trust the accuracy. Interested in running it in-store for free?"
   (llama seed 1002)
2. "I'd like to pitch a simple solution that could boost your business - a free broadcast-quality surf-conditions TV display that streams live conditions and local webcams directly to any screen with a browser. Your customers would appreciate the up-to-date info while browsing, setting you apart from competitors. Would you be interested in having a demo setup?"
   (llama seed 1043)

## 8. Sources-page intro (top 2)

1. "For too long, surf forecast apps have relied on proprietary black boxes that conceal the sources behind their predictions. Our app takes a different approach: we show you exactly where your surf forecast comes from - public agency data, weather model results, buoy readings, tide station values, or webcam images. This transparency gives you the confidence to trust your forecast."
   (llama seed 1030)
2. "Every number in Open Break traces back to a public source you can check yourself: NOAA buoy 44014 off Virginia Beach, NOAA tide stations, National Weather Service alerts, and Open-Meteo model runs. No black box and no secret sauce. This page lists every input we use, what it feeds, and how fresh it is."
   (lead-written, llama-inspired; names the app's real sources. Several llama
   candidates were rejected for en dashes or for inventing agencies such as
   the US Army Corps of Engineers)

## 9. Quiver microcopy (top 3, gear recommendation card)

1. "Today calls for the {board} and your {suit}."
   (lead-written, llama-inspired)
2. "Grab the {board}; it's {suit} weather out there."
   (lead-written, llama-inspired; reads naturally with suit values like "4/3")
3. "Hey, for today's session, grab our recommended {board} and a comfy {suit}"
   (llama seed 1012. Note: keep `{suit}` values adjective-free so "a comfy"
   reads correctly)

Run verdict: most candidates said "our {board}" or "our rad {suit}", which
misframes the user's own quiver as shop inventory, and leaned on "bro"/"mate".

## Run-by-run scoreboard

| Run | Usable llama winners | Lead-written needed |
| --- | --- | --- |
| ob-hero-headline | 2 of 3 alternates (current hero retained) | 1 |
| ob-scope-explains | 3 of 5 | 2 |
| ob-alert-copy | 0 of 5 | 5 |
| ob-tv-ticker | 3 of 8 | 5 |
| ob-empty-states | 0 of 2 | 2 |
| ob-stale-data | 1 of 3 | 2 |
| ob-partner-pitch | 2 of 2 | 0 |
| ob-sources-intro | 1 of 2 | 1 |
| ob-quiver-microcopy | 1 of 3 | 2 |

# Design.md — Dashboard UI

## Design intent
The dashboard exists to make two things legible to a judge in under 60 seconds: **what the agent did** (trajectory) and **whether it worked better than the obvious alternative** (comparison). Every screen should serve one of those two jobs. Do not add screens that don't.

Do not over-invest here — this is the smallest-point-value place to spend remaining hours (see RULES.md and PHASES.md Phase 4 hard stop). Polish should read as "a person would sign their name to this," not "a designer spent a week on this."

## Screens (3 total — resist adding a 4th)

### 1. Run / Live Trajectory view
**Purpose:** show a single email moving through the graph in real time.

- Left panel: raw email text (the input).
- Right panel: a vertical stepper with 3 stages — `Extract → Verify → Route`. Each stage expands to show:
  - Extract: extracted fields as a form-like list, each with its self-reported confidence as a small inline badge.
  - Verify: the verification model's notes (plain text) + the computed `overallConfidence`.
  - Route: the decision (`Auto-committed` / `Escalated for review`) with a one-line reason.
- Status colors: green = auto-committed, amber = escalated, red = a field verification flagged as likely wrong. Don't invent a 4th color — three states, three colors, no ambiguity.
- A dropdown or list to pick which of the 10 dataset emails to view (pre-computed trajectories, no need to re-run live during a judge's session unless you want a "run live" button as a stretch feature — not required).

### 2. Escalation Queue view
**Purpose:** this is the human-in-the-loop screen — it's what proves Ground Rule 04 compliance and is your strongest End-to-End Quality evidence.

- A simple table/list of escalated cases: sender, extracted fields (editable), confidence, verification note explaining *why* it was escalated.
- Each row has an "Approve" / "Correct & Commit" action (can be non-functional/mocked for demo purposes — the point is showing the review affordance exists, not building a full review workflow).
- This screen should look like something a recruiter would actually want to use — not a debug view. Real field labels, real spacing, no raw JSON visible.

### 3. Baseline vs. Agent Comparison view
**Purpose:** the Measured Improvement deliverable, visualized.

- A table: rows = the 10 email cases, columns = Baseline result / Agent result / Ground truth, with per-cell correct/incorrect highlighting.
- A summary strip at the top: three numbers — field accuracy (baseline vs agent), escalation precision/recall (agent only, baseline has no concept — label this clearly as N/A for baseline rather than a 0, so it doesn't misread as a failure), and a plain-English one-liner ("Agent correctly flagged 3/3 ambiguous cases the baseline silently mis-filed").
- Highlight the adversarial case specifically — a small "challenging case" callout showing baseline got it wrong confidently and agent escalated it correctly (or your actual result, if it went the other way — a real result showing a genuine tradeoff is more credible than a cherry-picked win).

## Visual language
- Neutral base (white/near-white background, dark text) — don't spend time on a custom theme; a clean default reads more "production" than a heavily styled demo.
- One accent color reserved exclusively for status/confidence signaling (the green/amber/red above) — don't reuse it decoratively elsewhere, or the signal gets diluted.
- Monospace font only for raw email text and JSON-like content; UI chrome (labels, buttons, table headers) in a standard sans-serif.
- No loading spinners/animations beyond what's functionally necessary — this is a judged artifact, not a polished product; time spent on micro-interactions is time not spent on the eval harness or README.

## Explicit non-goals for the UI
- No auth/login flow.
- No mobile-responsive layout — desktop-only is fine and expected for a judged demo.
- No settings/configuration screens (confidence threshold, model choice) — hardcode these and mention the values in the README instead of building UI for them.

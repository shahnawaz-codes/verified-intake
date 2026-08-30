# Build Phases

Assumes ~2.5 days remaining — adjust start time accordingly. Compliance checklist lives separately in RULES.md.

### Phase 0 — Setup & dataset (2-3 hrs)
- Scaffold Next.js + TS project with Next.js API routes as the unified backend (avoiding a separate Express server), install LangGraph.js, set up SQLite/JSON mock CRM store.
- Author the 10-case synthetic email dataset with hand-labeled ground truth (this is foundational — rushing it degrades your eval quality later, don't skip the adversarial/ambiguous cases to save time here).
- **Definition of done:** `emails.json` exists with 10 labeled cases, project boots locally.

### Phase 1 — Baseline (1-2 hrs)
- Single-prompt extractor, no verification, no escalation.
- Run it against the dataset, save raw outputs.
- **Definition of done:** baseline outputs exist for all 10 cases, unscored.

### Phase 2 — Agent graph (4-6 hrs, the core of your timeline)
- Build `extract` node. Test in isolation against 2-3 emails before wiring the full graph.
- Build `verify` node. This is where most of your engineering-quality points live — don't rush it to get to the dashboard sooner. Watch for the verify node sharing the same blind spots as extract (same model, similar prompting) — check whether it actually catches your adversarial case or just rubber-stamps it.
- Build `route` node (pure logic, fast).
- Wire trajectory logging at every node from the start, not bolted on later — retrofitting logging is more painful than building it in.
- **Definition of done:** agent runs end-to-end on all 10 cases, trajectory JSON files exist per case.

### Phase 3 — Eval harness (2-3 hrs)
- Score both baseline and agent against ground truth: field accuracy + escalation precision/recall.
- Output `results.json` + a printed summary table.
- **Definition of done:** you can state, with a number, "the agent beats/loses to baseline by X% on field accuracy and correctly escalates Y of Z ambiguous cases the baseline silently got wrong."
- **Checkpoint:** if the agent doesn't clearly beat the baseline here, this is your most valuable moment — don't hide it, iterate. A changelog entry showing "iteration 1 didn't beat baseline because X, iteration 2 fixed it by Y" is worth more to your score than a suspiciously perfect first attempt.

### Phase 4 — Dashboard (4-6 hrs)
- Live trajectory view (reads the JSON logs from Phase 2).
- Escalation queue view (the human-in-the-loop UI — this is your End-to-End Quality payoff).
- Baseline vs. agent comparison view (reads `results.json`).
- **Definition of done:** a judge can open the app, trigger a run, and see the agent's reasoning + the comparison without reading raw JSON.
- **Hard stop condition:** if you're still polishing UI with less than 6 hours before deadline, stop — move to Phase 5. An unfinished README/video costs you more points than a rougher dashboard.

### Phase 5 — Deliverables (3-4 hrs, do not compress this)
- Write README: user/bottleneck framing, Improvement Changelog (real entries from your actual iteration, including anything you tried and removed), hot take.
- Write reproduction guide, then **actually test it from a clean clone.**
- Record the ≤5 min video: baseline → one real execution → comparison → changelog highlight → what you cut and why.
- Package trajectory files as the 4th deliverable.
- **Definition of done:** all four deliverables exist, reproduction guide has been verified by literally running it.

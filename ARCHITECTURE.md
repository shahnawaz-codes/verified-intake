# Architecture — Verified Email-to-CRM Intake Agent

## 1. System overview

```
                        ┌─────────────────────────┐
                        │   Synthetic Email Set    │
                        │  (JSON, checked in repo) │
                        └────────────┬─────────────┘
                                     │
                     ┌───────────────┴────────────────┐
                     │                                 │
             ┌───────▼────────┐                ┌───────▼────────┐
             │  BASELINE PATH  │                │   AGENT PATH    │
             │ single prompt   │                │   LangGraph     │
             │ → JSON output   │                │  3-node graph   │
             └───────┬────────┘                └───────┬────────┘
                     │                                  │
                     └───────────────┬──────────────────┘
                                      │
                            ┌─────────▼─────────┐
                            │   Eval Harness      │
                            │ (compares both vs.  │
                            │  ground truth)      │
                            └─────────┬───────────┘
                                      │
                     ┌────────────────┴─────────────────┐
                     │                                    │
             ┌───────▼────────┐                 ┌─────────▼─────────┐
             │  Mock CRM Store │                 │  Trajectory Log    │
             │ (SQLite/JSON)   │                 │  (per-node events)  │
             └───────┬─────────┘                 └─────────┬───────────┘
                     │                                       │
                     └───────────────────┬───────────────────┘
                                          │
                               ┌──────────▼───────────┐
                               │  Next.js Dashboard     │
                               │  - live trajectory view│
                               │  - escalation queue    │
                               │  - baseline vs agent    │
                               │    comparison view      │
                               └────────────────────────┘
```

## 2. Tech stack
| Layer | Choice | Why |
|---|---|---|
| Agent framework | LangGraph (TypeScript) | Explicit graph/state model — easiest to reason about with zero prior LangGraph experience, and the "verification as a distinct node" pattern maps directly onto its API |
| LLM | Whatever model you have API access to (Claude via Anthropic API recommended) | Keep it swappable — hardcode nothing model-specific into prompts beyond what's necessary |
| Backend | Next.js API routes (avoiding a separate Express server) | Next.js API routes let backend + frontend live in one deployable app, which simplifies the reproduction guide |
| Mock CRM store | SQLite (via better-sqlite3) or a flat JSON file | No external DB dependency = simpler clean-environment reproduction |
| Frontend | Next.js + TypeScript + Tailwind | Matches stack constraints, fastest path to a polished dashboard given your existing skill |
| Live updates | Server-Sent Events (SSE) or simple polling | WebSockets are unnecessary complexity for a demo this size — do not add socket.io just to look sophisticated |
| Eval harness | Plain TS script, no framework | A rubric-scoring script you run via `npm run eval` — keep it dead simple and inspectable |

## 3. LangGraph agent design

**State schema:**
```typescript
interface AgentState {
  emailRaw: string;
  extractedFields: {
    contactName?: string;
    contactEmail?: string;
    roleOfInterest?: string;
    source?: string;       // referral / direct application / recruiter outreach
    nextAction?: string;   // schedule call / add to pipeline / reject / needs-info
  };
  fieldConfidence: Record<string, number>; // 0-1 per field
  overallConfidence: number;
  verificationNotes: string[];
  decision: "auto_commit" | "escalate";
  trajectory: TrajectoryEvent[]; // appended at every node
}
```

**Nodes (Exactly 3 LangGraph nodes):**
1. **`extract`** — prompts the LLM to pull structured fields from the raw email. Also asks the model to self-report a confidence score per field (this is a prompting technique, not a separate model call — keep node count low).
2. **`verify`** — a second, independent LLM call that re-reads the raw email and the *extracted* fields and checks them against each other (does the extraction actually match what's in the text — catches hallucinated fields the extract node invented). Outputs `overallConfidence` and `verificationNotes`. This node is the one doing the actual engineering work the rubric rewards — it's not a rubber stamp, it's an adversarial re-check.
3. **`route`** — pure logic (no LLM call): evaluates extraction state and sets `decision` to `"auto_commit"` or `"escalate"`. Enforces Ground Rule 04 (human approval before consequential action) for the escalated path.

> [!NOTE]
> **Node Architecture Boundary:** `commit` and `escalation_queue` actions are **NOT** separate LangGraph graph nodes. They are plain TypeScript function calls (side-effect handlers) triggered based on the decision set by the `route` node. The LangGraph agent graph itself consists of **strictly 3 nodes**: `extract → verify → route`.

**Required Fields & Escalation Rules:**
- **Required fields:** `contactName` and `contactEmail`.
- **Escalation trigger:** The `route` node sets `decision = "escalate"` if either required field (`contactName` or `contactEmail`) is missing, OR if `overallConfidence < 0.75`.
- **Optional/Context fields:** `roleOfInterest` and `source` are not required for auto-commit; if missing, they do not trigger escalation by themselves but should still be flagged in `verificationNotes`.
- **Agent-determined fields:** `nextAction` is assigned/inferred by the agent (e.g. schedule call / add to pipeline / reject / needs-info), not extracted directly from text, and is never a cause for escalation.

**Edges & Flow:**
```
extract → verify → route
                     ├─> decision: "auto_commit" ─> autoCommitHandler()        (function call)
                     └─> decision: "escalate"    ─> escalationQueueHandler()   (function call)
```

Keep it linear. No cycles/retries in v1 — a retry loop is a legitimate v2 changelog entry ("we considered adding a retry-on-low-confidence loop, decided against it because X") which gives you a free changelog entry and a hot-take candidate without having to build it.

## 4. Baseline design
One direct prompt: "Extract the following fields from this email: [list]. Return JSON." No verification, no confidence scoring, no escalation logic. This must run on the exact same email set as the agent path — the PDF requires a fair comparison, so don't give the baseline a worse prompt than you'd write in good faith.

## 5. Data model

**Synthetic email dataset** (`/data/emails.json`) — minimum 10 cases, structure:
```typescript
interface EmailCase {
  id: string;
  rawText: string;
  groundTruth: {
    contactName: string;
    contactEmail: string;
    roleOfInterest: string;
    source: string;
    nextAction: string;
    shouldEscalate: boolean; // hand-labeled: is this genuinely ambiguous?
  };
  tags: string[]; // e.g. ["clean", "multi-intent", "missing-info", "ambiguous"]
}
```
Deliberately include:
- 6-7 "clean" cases (single clear intent, complete info)
- 2 "ambiguous" cases (candidate applying to two roles; a referral with no explicit next action)
- 1 "incomplete" case (missing contact email or role)
- 1 adversarial case designed to bait a confident wrong extraction (e.g., a rejection email that mentions a role name only in passing — tests whether extract node hallucinates intent from a keyword match)

## 6. Trajectory logging format (for deliverable #4)
Every node appends a `TrajectoryEvent`:
```typescript
interface TrajectoryEvent {
  node: string;
  timestamp: string;
  input: unknown;
  output: unknown;
  reasoning?: string; // if the LLM call includes a rationale, capture it
}
```
Dump this to `/trajectories/{emailId}.json` per run. The dashboard reads these directly — this is both your UI data source and your literal deliverable #4, so build it once and get both.

## 7. Eval harness
`npm run eval` runs both baseline and agent across all cases in `emails.json`, scores field-level accuracy against `groundTruth`, computes escalation precision/recall for the agent path (baseline has no escalation concept — note this explicitly as an asymmetry in the report), and writes a `results.json` + prints a summary table. This script IS your Measured Improvement deliverable — keep its output format simple enough to paste directly into the README.

## 8. Known Limitation & Proposed Direction (Future Work)

### Structural Coincidence vs. Semantic Understanding in Routing

In the current implementation, `routeNode` evaluates extraction state by checking required fields (`contactName` and `contactEmail`), `overallConfidence < 0.75`, and risk keywords in `verificationNotes`.

While this routing logic achieves 100% precision and recall on our synthetic benchmark, it contains a documented architectural limitation regarding **Semantic Intent**:
- **Coincidental Routing on Adversarial/Non-Candidate Emails**: In `email-010` (an HR rejection letter), `contactName` and `contactEmail` are `null`. The `verifyNode` correctly identifies that `contactName` is `null` *intentionally* because the sender is an HR representative issuing an outbound rejection notice, not an inbound job candidate. However, `routeNode` escalates `email-010` simply because `contactName` and `contactEmail` are missing (a structural missing-field check).
- **The Failure Mode Asymmetry**:
  1. **Incomplete Lead** (`email-008`, `email-009`): Valid candidate inquiry missing required contact info $\rightarrow$ Escalated for **human data enrichment**.
  2. **Adversarial Non-Candidate Notice** (`email-010`): Outbound HR rejection letter where no applicant identity exists $\rightarrow$ Escalated because **no candidate CRM record should be created**.

Both failure modes produce the same decision (`escalate`) in our current evaluation harness. Consequently, the routing logic currently succeeds on `email-010` by **structural coincidence** rather than **semantic understanding**.

### Proposed Fix: Explicit `VerificationVerdict` Classification

In a future iteration (v2), the `verify` node should be upgraded to emit a structured, typed classification enum (`VerificationVerdict`) rather than relying on unstructured text notes and raw null checks:

```typescript
// Proposed Future Type (v2)
export type VerificationVerdict = 
  | "valid_applicant"           // Clean direct lead
  | "agency_submission"         // Third-party recruiter submitting candidate
  | "multi_intent"              // Candidate applying for multiple roles simultaneously
  | "incomplete_lead"           // Candidate inquiry missing required contact info
  | "adversarial_non_candidate"; // HR rejection letter / non-applicant notice
```

#### Proposed `routeNode` Switch Consumption Pattern:

```typescript
// Sketch of proposed future routeNode handling (v2)
switch (verifyOutput.verdictCategory) {
  case "valid_applicant":
    return autoCommitHandler(state);

  case "incomplete_lead":
    return escalationQueueHandler(state, "Escalated for human data enrichment (missing contact info)");

  case "agency_submission":
  case "multi_intent":
    return escalationQueueHandler(state, `Escalated for manual review: ${verifyOutput.verdictCategory}`);

  case "adversarial_non_candidate":
    return escalationQueueHandler(state, "Escalated: Non-candidate email / HR rejection letter detected");
}
```


# PRD — Verified Email-to-CRM Intake Agent

## 0. One-liner
An agent that reads inbound emails, extracts structured CRM data, checks its own extraction confidence, and either commits the record automatically or escalates it to a human — instead of guessing.

## 1. Problem & User
**Who has this problem:** Small sales/support/recruiting teams (1-10 people) who don't have dedicated ops staff. Someone — a founder, an SDR, a recruiter — manually reads every inbound email and re-types the relevant fields into a CRM or spreadsheet.

**The bottleneck:** This is repetitive, low-skill, but *not* low-stakes — a mis-typed field or a missed lead costs real money. Existing "AI email parsers" solve the easy 80% (clean, single-intent emails) and silently get the ambiguous 20% wrong (multi-intent emails, missing info, sarcasm/negation) with the same false confidence as the easy cases. Nobody currently distinguishes "I'm sure" from "I'm guessing."

**Why it's worth solving now:** The cost of automating isn't the extraction — every LLM can extract fields. The cost is trusting the extraction enough to remove the human. Nobody wants a CRM silently corrupted by confident wrong answers.

## 2. Goals
- Build an agent that extracts structured CRM fields from raw email text.
- Add a verification step that scores its own confidence per field, not just per email.
- Route low-confidence extractions to a human-review queue instead of auto-committing.
- Prove, with a fair baseline and a shared eval set, that this pipeline beats a single-prompt extractor on accuracy and on **trustworthiness** (does it know when it doesn't know).

## 3. Non-goals (explicit scope cuts — state these in the README)
- **No real CRM integration.** A mock CRM (local JSON/SQLite store + dashboard view) stands in. Real API integration (Salesforce/HubSpot) adds auth/rate-limit risk for zero rubric benefit.
- **No cross-email memory / thread history.** Each email is scored independently. Adding sender-history context is a legitimate v2 feature but risks the timeline for a payoff that's hard to demo cleanly in 5 minutes.
- **No multi-agent orchestration.** One graph, three purposeful nodes. The rubric explicitly rewards purposeful design over component count — do not add agents to look more sophisticated.
- **No live email inbox connection (IMAP/Gmail API).** Use a synthetic email dataset. Real inbox auth is a demo-day failure point, not a scoring opportunity.

## 4. Users & scenario
Primary persona: a solo recruiter or SDR triaging 30-50 inbound emails/day. Demo scenario: recruiting inquiries (candidate applications, referral intros, recruiter outreach) — chosen because CRM fields are well-defined (name, role, source, next action) and ambiguity is easy to construct realistically (a candidate applying for two roles, a referral with incomplete contact info, a rejection-with-reapply-interest email).

## 5. Success metrics
| Metric | Definition | Why it matters |
|---|---|---|
| **Primary: Field-level extraction accuracy** | % of CRM fields correctly extracted, per email, vs. hand-labeled ground truth | Direct measure of the core task |
| **Secondary: Escalation precision/recall** | Of emails the agent should have escalated (ambiguous/incomplete), what % did it correctly flag vs. auto-commit wrongly? | This is the actual differentiator vs. baseline — the "hot take" metric |
| **Secondary: Human time per task (estimated)** | Baseline = full manual read+type per email. Agent = review time for escalated emails only | Ties back to real user value |

## 6. Rubric self-check (map before submitting)
| Criterion | Pts | How this project earns it |
|---|---|---|
| Problem & User Value | 15 | Named user (recruiter/SDR), concrete bottleneck, believable synthetic dataset |
| Agent Solution & Engineering | 30 | Verification node is the purposeful design choice — not decoration |
| End to End Quality | 20 | Dashboard makes escalation queue usable by a real reviewer, not a JSON dump |
| Measured Improvement | 15 | Baseline (single prompt) vs. agent, same 10+ cases, shared rubric |
| Reproducibility | 15 | Synthetic dataset checked into repo, seeded, documented run commands |
| Hot Take / Insights | 5 | "Confidently wrong vs. correctly uncertain" — a reliability insight, not a generic hallucination note |

## 7. Deliverables (per competition PDF — do not skip any)
1. Full code + README (user/bottleneck framing) + Improvement Changelog
2. Reproduction guide (clean-environment setup, exact commands, expected output, runtime/cost)
3. ≤5 min solution video (baseline → execution → comparison → changelog highlight → what you cut)
4. Agent trajectories (representative runs showing tool calls, verification scores, escalation decisions)

## 8. Timeline
See RULES.md and PHASES.md. Total budget: ~2.5 days.

## 9. Risks
- **LangGraph unfamiliarity** — mitigated by keeping the graph to 3 nodes, learnable in hours, not days.
- **Synthetic dataset too easy/too hard** — mitigated by deliberately authoring at least 2 ambiguous edge cases (see eval design in ARCHITECTURE.md).
- **Scope creep into dashboard polish at the expense of eval rigor** — Measured Improvement + Reproducibility are worth 30 combined points; do not let frontend work eat that budget.

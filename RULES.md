# Rules — Ground Rules Compliance Checklist

Source: competition PDF "Ground rules" section. Check these off explicitly in your README — don't assume judges will infer compliance from the code alone.

| # | Rule | How this project satisfies it |
|---|---|---|
| 01 | Can build with tools you know | Next.js/TS is your existing stack — state this plainly, don't oversell it as novel |
| 02 | Clarify what existed before vs. what you added | State: "LangGraph, Next.js, and the LLM API are pre-existing tools; the graph design, verification prompts, escalation logic, dataset, and dashboard are original to this submission" |
| 03 | Respect tool/service licenses | Use official LangGraph.js + your LLM provider's API under their terms — no scraping, no ToS violations |
| 04 | Human approval before consequential action | The `route` node's escalation path — low-confidence records never auto-commit to the CRM without review |
| 05 | Qualified human reviewer for significant-impact solutions | Explicitly state in README that this is a decision-support tool for a human reviewer, not an autonomous hiring/rejection system |
| 06 | Legal/ethical, respects people's data | Synthetic data only — state this clearly |
| 07 | Use permitted data | 100% synthetic email dataset, authored by you, checked into the repo |
| 08 | No credentials in submission | `.env.example` only, real `.env` gitignored — check this before zipping the submission |
| 09 | Connect every claim to evidence | Every number in your README's comparison table must trace to `results.json` from the eval harness — no eyeballed claims |
| 10 | Reproducible from clean environment | Test this yourself: clone to a fresh folder, follow your own reproduction guide word for word, before submitting |

## Explicit cut list (put this in the README, not just here)
State these plainly rather than leaving them unmentioned — the PDF rewards clarity about scope, not just scope itself.

- Cross-email/thread memory — cut to protect timeline, noted as v2.
- Multi-agent orchestration — cut deliberately; three purposeful nodes chosen over more agents for their own sake.
- Real CRM API integration — mock store used instead; real auth/rate-limits add demo-day risk with no rubric upside.
- Retry-on-low-confidence loop — considered, not built; explain why in the changelog (this is a legitimate, cheap changelog entry).

---
name: ai-use-case-review
description: Review a proposed enterprise AI use case and recommend Go, Pilot or Park, with an ROI model (payback, NPV, break-even) and a one-page decision memo. Use this whenever someone asks whether an AI idea, agent, copilot or automation is worth funding, wants a business case or ROI for an AI project, needs to prioritize several AI ideas, or is deciding what a pilot must prove, even if they don't say "scorecard" or "ROI".
---

# AI use-case review

Turn an AI idea into a funding decision a CFO and a CISO would both accept:
a scored recommendation (Go, Pilot or Park), the money behind it, the
break-even a pilot has to beat, and the risks to manage.

The judgment lives in two bundled tools, so the review is consistent and
repeatable rather than improvised:

- `scripts/roi.py` models benefit range, full costs, NPV, payback and break-even.
- `scripts/score.py` scores 13 criteria in four pillars (Value, Feasibility,
  Risk, Adoption), applies hard gates, and decides.

`references/scorecard.md` explains every criterion with 1/3/5 anchors. Read
it before scoring; the anchors are what make two reviewers give the same score.

## Workflow

### 1. Understand the use case

Get, in the user's words: what the AI does, who uses it, what decision or
task it changes, who owns the outcome, and what happens today without it.

Then collect the numbers the ROI model needs. Ask for everything missing in
one short batch rather than one question at a time:

- Baseline: units of work per year, minutes per unit today, loaded cost per hour
- Expected improvement: a low / base / high share of time saved
- Adoption by year, and how much saved time really becomes money (realization)
- Costs: one-time build and change management; per-unit model cost; yearly platform and people

If the user doesn't know a number, propose a clearly labeled estimate with a
cautious range, and record it as an assumption. Never present an estimate
as a fact: the whole point of the review is to show what has to be proven.
If they don't know the baseline at all, say so in the memo; the scorecard's
measurability gate will cap the decision at Pilot, which is the right call.

### 2. Model the ROI first

Copy `assets/roi-template.yaml` to a working file, fill it in, and run:

```bash
python scripts/roi.py <use-case>-roi.yaml
```

Requires Python 3.10+ and PyYAML (`pip install pyyaml`). Note the
break-even improvement and the two suggested scorecard scores it prints
(`business_impact` and `run_cost`).

### 3. Score the use case

Copy `assets/scorecard-template.yaml`, use the two scores from step 2, and
score the other eleven criteria against the anchors in
`references/scorecard.md`, each with one line of evidence. Then run:

```bash
python scripts/score.py <use-case>-scorecard.yaml --summary-dir .
```

To compare several ideas, pass all their scorecard files at once; the
script ranks them.

If Python isn't available, apply the same rubric by hand: average each
pillar, weight them (Value 35%, Feasibility 25%, Risk 20%, Adoption 20%),
use the thresholds and gates in `references/scorecard.md`, and say in the
memo that it was scored by hand.

### 4. Write the decision memo

Write `<use-case>-review.md` with this structure, one page at most:

```markdown
# <Use case>: <Go | Pilot | Park>

<One sentence: the decision and the main reason, with the number that drives it.>

## The numbers
| | Low | Base | High |
| NPV over N years | | | |
| Payback | | | |
Break-even: the use case pays back if it saves at least X% of time per unit.

## Scorecard
Weighted score X.XX / 5 · Value · Feasibility · Risk · Adoption
Gates triggered: <list, or "none">

## Risks to manage
<The three weakest criteria and the known risks, each with a mitigation.>

## What the pilot must prove   (Pilot only)
<Exit criteria: improvement above break-even, minimum adoption, quality bar, stop date.>

## Next step
<One concrete action, owner and date.>

## Assumptions
<Every estimated number, so the reader knows what to verify.>
```

Lead with the decision. Use the low case honestly: if it loses money, say
so, because that is exactly what a pilot exists to rule out.

### 5. Hand over

Give the user the memo, plus the two YAML files so they can update the
numbers later and re-run. Suggest re-running the ROI model with real pilot
results when they have them.

## Judgment notes

- **Don't inflate.** A Park with clear reasons is a good outcome. It saves
  money and protects credibility for the next proposal.
- **Gates beat averages.** No baseline, no sponsor, or a risk scored 1
  limits the decision no matter how high the other scores are.
- **Realization is where most AI business cases go wrong.** Saved minutes
  are money only if they avoid hiring or are redeployed to valuable work.
  Challenge a realization above 0.7 unless the user can say where the time goes.
- **People cost more than tokens.** Someone has to own evaluations, prompts
  and data upkeep. If `people_per_year` is zero, ask who will do that.
- **Confidential data.** Real company figures stay in the user's files. Don't
  put them in examples or anywhere they would be shared.

## Example

`examples/support-reply-drafting-review.md` is a complete memo for a
fictional support use case: Go at 4.05, base-case NPV $179K, payback in
20 months, 17% break-even.

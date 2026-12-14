# roi-model

**Purpose:** turn an AI use case into numbers a CFO will accept: a benefit
range, full costs, NPV, ROI, payback and the **break-even improvement** the
pilot has to beat.

**When to use it:** before funding a pilot (is the prize worth it?), when
designing one (what must it prove?), and after it (did it clear the bar?).

## Quick start

Requires Python 3.10+ and the packages in the repo's
[`requirements.txt`](../../requirements.txt).

```bash
cd templates/roi-model
python roi.py examples/support-reply-drafting.yaml
```

```text
Support reply drafting  (break-even improvement: 17%; scorecard: business_impact=4, run_cost=4)
  Scenario   Improve        NPV     ROI   Payback   Net/yr at steady state
  low            15%      -$53K     -4%    > 3 yr                     $84K
  base           25%      $179K     59%     20 mo                    $201K
  high           35%      $411K    123%     14 mo                    $318K
```

Read it like this: the base case pays back in 20 months, but the low case
loses money. Break-even is 17%, so **the pilot's job is to prove handle time
falls by well over 17%** on tickets that use the drafts. That is a far
sharper pilot goal than "see if agents like it."

Write a one-page summary for the funding conversation:

```bash
python roi.py examples/*.yaml --summary-dir summaries
```

See [the sample summary](examples/summaries/support-reply-drafting.md).

## How the model works

```text
hours saved  = volume × adoption × minutes per unit × improvement ÷ 60
benefit      = hours saved × loaded cost per hour × realization  (+ other benefits)
run cost     = volume × adoption × model cost per unit + platform + people
net (yearly) = benefit − run cost
NPV          = − one-time costs + Σ net ÷ (1 + discount rate)^year
```

Four inputs do most of the work, and they are where business cases usually go wrong:

| Input | Why it matters | Common mistake |
| --- | --- | --- |
| **Baseline** | Everything scales from it | Estimating it instead of measuring it |
| **Improvement range** | Shows the uncertainty honestly | One optimistic number from a demo |
| **Adoption ramp** | Value arrives over years, not on launch day | Assuming 100% use in year one |
| **Realization** | Saved time is only money if it avoids hiring or is redeployed | Counting every saved minute as cash |

People and platform costs are included on purpose. Model fees are often the
smallest line; the owner who keeps evaluations, prompts and data current is
usually the largest.

## Connecting to the scorecard

The model suggests two [use-case scorecard](../use-case-scorecard/) scores:

| Scorecard criterion | Derived from | Default bands |
| --- | --- | --- |
| `business_impact` | Base-case net benefit per year at steady state | < $0 → 1, < $50K → 2, < $150K → 3, < $500K → 4, else 5 |
| `run_cost` | Run cost as a share of benefit at steady state | ≤ 20% → 5, ≤ 40% → 4, ≤ 60% → 3, ≤ 100% → 2, else 1 |

Tune the bands at the top of `roi.py` to your company's size: $200K a year
is material for a mid-size business and a rounding error for a global one.

## After the decision

Re-run the model with pilot results in place of estimates:

1. Replace `improvement.base` with the measured improvement against a control group.
2. Replace `adoption` year 1 with actual usage.
3. Replace costs with actual spend.

If the measured improvement is below break-even, stop or redesign. If it is
above, you have the numbers for the scale-up decision.

## Files

| File | What it is |
| --- | --- |
| [`roi.py`](roi.py) | The model: scenario table, one-page summaries, JSON |
| [`template.yaml`](template.yaml) | Blank use case to copy |
| [`examples/`](examples/) | A worked example and its summary |
| [`tests/`](tests/) | Tests, including a hand-calculated case |

## Limits

- Models time savings, the most common AI benefit. Revenue uplift or risk reduction can be added as `other_annual_benefits`, but deserve their own model.
- Costs are flat after year 1 apart from usage; add your own escalation if model prices or volumes will change.
- The numbers in the example are fictional.

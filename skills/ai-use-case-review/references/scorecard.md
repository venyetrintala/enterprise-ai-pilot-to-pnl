# Use-case scorecard rubric

Score each criterion from 1 to 5. **5 is always the best outcome for the
business**, so in the Risk pillar 5 means low risk. Use the anchors below;
pick 2 or 4 when the truth sits between them. Write one line of evidence
for every score, because a score without evidence is an opinion.

## Pillars and weights

| Pillar | Weight | Question it answers |
| --- | --- | --- |
| Value | 35% | Will this move a number the business cares about, and can we prove it? |
| Feasibility | 25% | Can we build it with the data and systems we have? |
| Risk | 20% | What happens when it's wrong, and who is exposed? |
| Adoption | 20% | Will people actually use it, and does someone own the result? |

## Criteria and anchors

### Value

| Criterion | 1 | 3 | 5 |
| --- | --- | --- | --- |
| Business impact | Nice to have; no clear cost or revenue effect | Noticeable gain for one team | Material effect on cost, revenue or cycle time |
| Measurability | No baseline, no agreed metric | Metric agreed; baseline estimated | Baseline tracked today; metric owned |
| Strategic fit | Unrelated to current priorities | Supports a team goal | Directly supports a company priority |

### Feasibility

| Criterion | 1 | 3 | 5 |
| --- | --- | --- | --- |
| Data readiness | Data doesn't exist or can't be accessed | Exists, needs cleanup or new access | Clean, current, accessible |
| Technical complexity | Research problem; unproven approach | Known pattern with real engineering work | Standard pattern; days to prototype |
| Integration | Needs new systems or major changes | Workable APIs with some gaps | Plugs into existing systems and identity |
| Run cost | Running it costs as much as it saves | Run cost is about half the benefit | Run cost is a small fraction of the benefit |

### Risk (5 = low risk)

| Criterion | 1 | 3 | 5 |
| --- | --- | --- | --- |
| Data sensitivity | Regulated or highly confidential data | Some personal or internal data; can be masked | Public or non-sensitive data |
| Error impact | Errors reach customers or money directly | Errors caught in review, with some cost | Errors are cheap and easy to correct |
| Regulatory exposure | Heavily regulated decision | Some compliance review needed | No specific obligations |

### Adoption

| Criterion | 1 | 3 | 5 |
| --- | --- | --- | --- |
| Workflow fit | Requires a new tool or process | Small change to current work | Appears where people already work |
| Executive sponsor | No owner | Interested sponsor, no budget | Named owner with budget and the metric |
| User readiness | Users resist or fear it | Mixed; needs training and proof | Users are asking for it |

## How the decision is made

1. Each pillar score is the average of its criteria (three each, four for Feasibility).
2. The weighted score combines the pillars using the weights above.
3. **Go** at 3.8 or higher, **Pilot** from 3.0 to 3.79, **Park** below 3.0.
4. Gates then cap the decision, because a high average can't hide a blocker:

| Gate | Best possible decision |
| --- | --- |
| Measurability scored 2 or lower | Pilot: no baseline means no provable P&L |
| Any Risk criterion scored 1 | Pilot: mitigate first |
| Executive sponsor scored 1 | Park: no one owns the outcome |
| Any pillar averaging below 2.0 | Park |

## Where the numbers come from

Two criteria should come from the ROI model (`scripts/roi.py`), not from
judgment: **business impact** (net benefit per year) and **run cost** (run
cost as a share of benefit). The model prints both scores. The rest are
judgment calls, which is why every score needs a line of evidence.

## Setting the thresholds

The Go and Pilot thresholds (3.8 and 3.0) are a starting point, not a law.
To calibrate them for your organization:

1. Score five to ten past AI projects whose outcomes you know.
2. Check where the ones that paid off and the ones that didn't land.
3. Move the thresholds so the scorecard would have made the calls you now
   wish you had made, and record why.

Re-check once a year. A threshold nobody can explain is a threshold nobody trusts.

## After the decision

The decision is the start of the work, not the end of it.

| Decision | Agree before starting | Review |
| --- | --- | --- |
| **Pilot** | Exit criteria: improvement above the ROI model's break-even, a minimum adoption rate, a quality bar (for example, share of drafts accepted with light edits), and a stop date | At the stop date: scale, extend once with a reason, or stop |
| **Go** | Benefit owner, success metric, baseline, and the ROI model's base case as the target | 90 days after launch, then quarterly: actual versus base case |
| **Park** | What would have to change to revisit it | When that change happens, not on a timer |

Stop a pilot when any of these hold at its stop date:

- Measured improvement is below break-even and no change in design would close the gap.
- Users don't adopt it without being made to.
- The risk mitigations cost more than the benefit.

Stopping a pilot that missed its criteria is a success of the process, not a failure of the team.

## Adapting it

Weights, thresholds and criteria live at the top of `scripts/score.py`. Change them
to fit your organization, and keep this file in step so the rubric and the
math agree.

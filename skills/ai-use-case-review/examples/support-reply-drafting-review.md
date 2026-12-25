# Support reply drafting: Go

Fund it: the base case pays back in 20 months and returns $179K over three
years, and the pilot only needs to show handle time falling by more than 17%
to break even.

*Fictional example produced with this skill. All numbers are illustrative.*

## The numbers

| | Low | Base | High |
| --- | --- | --- | --- |
| Time saved per ticket | 15% | 25% | 35% |
| NPV over 3 years (10% discount) | -$53K | $179K | $411K |
| Payback | over 3 years | 20 months | 14 months |
| Net benefit per year at steady state | $84K | $201K | $318K |

**Break-even:** the use case pays back within three years if it saves at
least **17%** of handle time on tickets that use the drafts.

One-time cost is $180K (build and rollout). Running cost is about $90K a
year, two-thirds of it the part-time owner for evaluations, prompts and
knowledge-base upkeep, not model fees.

## Scorecard

Weighted score **4.05 / 5** · Value 4.33 · Feasibility 4.00 · Risk 3.67 · Adoption 4.00

Gates triggered: none. Handle time and CSAT are already tracked per ticket,
and the VP of Support owns both the budget and the metric.

## Risks to manage

| Risk | Mitigation |
| --- | --- |
| Tickets contain names and emails (data sensitivity 3/5) | Redact personal data before the model call; log what is sent |
| Some agents fear quality targets (user readiness 3/5) | Agent-led rollout, quality targets unchanged for the first quarter |
| Confident drafts from an out-of-date knowledge base | Show the source article with every draft; flag articles older than 6 months |
| Rubber-stamping once trust builds | Sample 5% of sent replies weekly for quality review |

## Next step

Approve the production build with the VP of Customer Support as owner, a
target of 25% lower handle time on assisted tickets, and a benefits review
90 days after launch against the base case.

## Assumptions

- Handle time falls at least 25% on tickets where the draft is used; to be measured against a control group
- 60% of saved time turns into avoided hiring as volume grows, not idle time
- Adoption reaches 50% of tickets in year 1, 80% in year 2 and 90% in year 3
- Model and retrieval cost stays near $0.03 per ticket

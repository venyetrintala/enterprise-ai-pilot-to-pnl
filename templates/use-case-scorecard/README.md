# use-case-scorecard

**Purpose:** decide which AI use cases to fund (Go), test (Pilot) or set
aside (Park), with the reasoning written down.

**When to use it:** when you have more AI ideas than budget, before a
portfolio review, or when a pilot needs a clear go/no-go call.

## Quick start

Requires Python 3.10+ and the packages in the repo's [`requirements.txt`](../../requirements.txt).

```bash
cd templates/use-case-scorecard
python score.py examples/*.yaml
```

```text
#  Use case                  Decision  Score  Value  Feasibility  Risk  Adoption
-  ------------------------  --------  -----  -----  -----------  ----  --------
1  Support reply drafting    Go        4.05   4.33   4.00         3.67  4.00
2  Contract clause review    Pilot     3.23   3.67   3.00         2.33  3.67
3  Autonomous pricing agent  Park      2.35   3.00   2.00         2.33  1.67
```

Write a one-page summary for each use case:

```bash
python score.py examples/*.yaml --summary-dir summaries
```

See [the sample summaries](examples/summaries/) for what they look like.

## Score your own use case

1. Copy [`template.yaml`](template.yaml) and give it your use case's name.
2. Score all thirteen criteria 1–5 using the anchors in [`scorecard.md`](scorecard.md), with one line of evidence each.
3. Run `python score.py your-file.yaml --summary-dir summaries`.
4. Bring the summary to the funding conversation, not the raw scores.

## How it decides

Thirteen criteria in four pillars, weighted: **Value 35%**, **Feasibility
25%** (including run cost), **Risk 20%**, **Adoption 20%**. A weighted score of 3.8+ is Go, 3.0–3.79 is Pilot, and
below 3.0 is Park. Gates then cap the decision, so a strong average can't
hide a blocker such as no baseline metric or no executive sponsor. Details
are in [`scorecard.md`](scorecard.md), which also covers how to set the
thresholds and what to agree before a pilot starts (exit criteria) and after
a Go (benefits reviews).

**Use it with the [ROI model](../roi-model/).** The model calculates two of
the scores, business impact and run cost, from real numbers, and gives each
pilot its break-even target.

## Files

| File | What it is |
| --- | --- |
| [`scorecard.md`](scorecard.md) | The rubric: criteria, 1/3/5 anchors, weights and gates |
| [`template.yaml`](template.yaml) | Blank use case to copy |
| [`score.py`](score.py) | Scoring script: ranked table, one-page summaries, JSON |
| [`examples/`](examples/) | Three sample use cases and their summaries |
| [`tests/`](tests/) | Tests for the scoring rules |

## Limits

- It structures judgment; it doesn't replace it. Scores are only as good as the evidence behind them.
- Weights and thresholds are a starting point. Tune them in `score.py` for your organization.
- The examples are fictional and use no real company data.

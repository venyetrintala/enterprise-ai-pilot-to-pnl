# ai-use-case-review

**Purpose:** an agent skill that reviews a proposed AI use case and writes a
one-page Go / Pilot / Park decision memo, backed by an ROI model and a
13-criterion scorecard.

**When to use it:** someone asks "is this AI idea worth funding?", needs a
business case for an AI project, or wants to rank several ideas.

## Install

The folder is self-contained: the scoring and ROI scripts, the rubric and
the templates are bundled inside it.

**Claude Code** (personal, available in every project):

```bash
cp -r skills/ai-use-case-review ~/.claude/skills/
```

Or per project: copy it to `.claude/skills/` in that repository.

**Claude apps:** zip the folder and upload it where you manage your skills.

The scripts need Python 3.10+ and PyYAML (`pip install pyyaml`). Without
Python, the skill applies the same rubric by hand and says so in the memo.

## Try it

Ask Claude something like:

> We're thinking about an AI assistant that drafts first replies to support
> tickets. About 240,000 tickets a year, 12 minutes each, $45 an hour fully
> loaded. Is it worth it?

You get a memo like [the example](examples/support-reply-drafting-review.md),
plus the two YAML files to update and re-run later.

## How it works

1. Gathers the use case and the numbers, asking for missing ones in one batch and labeling every estimate.
2. Runs `scripts/roi.py`: scenarios, NPV, payback, break-even, and two suggested scores.
3. Runs `scripts/score.py`: weighted score, gates, decision.
4. Writes the memo: decision first, then numbers, risks with mitigations, pilot exit criteria and assumptions.

## Files

| File | What it is |
| --- | --- |
| [`SKILL.md`](SKILL.md) | The instructions the agent follows |
| [`scripts/`](scripts/) | Copies of the repo's [scorecard](../../templates/use-case-scorecard/) and [ROI model](../../templates/roi-model/) scripts; a test keeps them in sync |
| [`references/scorecard.md`](references/scorecard.md) | Rubric with 1/3/5 anchors, weights and gates |
| [`assets/`](assets/) | Blank YAML templates |
| [`examples/`](examples/) | A finished memo |

## Limits

- The memo is only as good as the numbers. Estimates are labeled as such; a pilot should replace them.
- Models time savings. Revenue or risk benefits can be added as `other_annual_benefits` but deserve their own analysis.

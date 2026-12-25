#!/usr/bin/env python3
"""Score enterprise AI use cases and decide: Go, Pilot or Park.

Usage:
    python score.py examples/*.yaml
    python score.py examples/*.yaml --summary-dir summaries
    python score.py my-use-case.yaml --json

Each use case is a YAML file (see template.yaml). Every criterion is scored
1-5 with a short evidence note. The script averages criteria into four
pillars, applies pillar weights, checks a few hard gates, and prints a
ranked table. With --summary-dir it also writes a one-page Markdown
summary per use case.
"""

from __future__ import annotations

import argparse
import json
import sys
from dataclasses import dataclass, field
from pathlib import Path

import yaml

# ---------------------------------------------------------------------------
# The rubric. Change weights or criteria here; scorecard.md explains each one.
# For every criterion, 5 is the best outcome for the business. In the risk
# pillar that means 5 = LOW risk.
# ---------------------------------------------------------------------------

PILLARS: dict[str, dict] = {
    "value": {
        "label": "Value",
        "weight": 0.35,
        "criteria": {
            "business_impact": "Size of the measurable outcome (cost, revenue, cycle time)",
            "measurability": "A baseline exists and the result can be measured",
            "strategic_fit": "Supports a stated business priority",
        },
    },
    "feasibility": {
        "label": "Feasibility",
        "weight": 0.25,
        "criteria": {
            "data_readiness": "The data needed exists, is accessible and good enough",
            "technical_complexity": "Simple to build with today's models and tools",
            "integration": "Fits existing systems, APIs and identity",
            "run_cost": "Ongoing model, platform and people cost is small next to the benefit",
        },
    },
    "risk": {
        "label": "Risk",
        "weight": 0.20,
        "criteria": {
            "data_sensitivity": "Little personal, confidential or regulated data involved",
            "error_impact": "A wrong answer is cheap to catch and fix",
            "regulatory_exposure": "Few legal, compliance or audit obligations",
        },
    },
    "adoption": {
        "label": "Adoption",
        "weight": 0.20,
        "criteria": {
            "workflow_fit": "Fits how people already work",
            "executive_sponsor": "A named owner with budget and authority",
            "user_readiness": "Users want it and can be trained quickly",
        },
    },
}

GO_THRESHOLD = 3.8
PILOT_THRESHOLD = 3.0
DECISION_RANK = {"Go": 0, "Pilot": 1, "Park": 2}

NEXT_STEPS = {
    "Go": (
        "Fund a production build with a named owner, success metric and a 90-day benefits review "
        "against the ROI model's base case."
    ),
    "Pilot": (
        "Run a time-boxed pilot (6-8 weeks) with exit criteria agreed up front: the break-even "
        "improvement from the ROI model, a minimum adoption rate and a quality bar. Close the "
        "weakest areas above, then re-score."
    ),
    "Park": "Don't fund now. Revisit when the gaps above are resolved.",
}


class ScorecardError(ValueError):
    """Raised when a use-case file is missing data or has invalid scores."""


@dataclass
class Result:
    name: str
    owner: str
    summary: str
    source: str
    pillar_scores: dict[str, float]
    weighted: float
    decision: str
    reasons: list[str] = field(default_factory=list)
    weakest: list[tuple[str, str, int, str]] = field(default_factory=list)
    known_risks: list[str] = field(default_factory=list)


# ---------------------------------------------------------------------------
# Loading and validation
# ---------------------------------------------------------------------------


def load_use_case(path: Path) -> dict:
    try:
        data = yaml.safe_load(path.read_text(encoding="utf-8"))
    except yaml.YAMLError as exc:
        raise ScorecardError(f"{path}: not valid YAML ({exc})") from exc
    if not isinstance(data, dict):
        raise ScorecardError(f"{path}: expected a mapping at the top level")
    data["_source"] = str(path)
    return data


def _criterion(data: dict, pillar: str, key: str, source: str) -> tuple[int, str]:
    entry = (data.get("scores") or {}).get(pillar, {}).get(key)
    if entry is None:
        raise ScorecardError(f"{source}: missing score for {pillar}.{key}")
    if isinstance(entry, dict):
        score, note = entry.get("score"), str(entry.get("evidence", "")).strip()
    else:
        score, note = entry, ""
    if isinstance(score, bool) or not isinstance(score, int) or not 1 <= score <= 5:
        raise ScorecardError(f"{source}: {pillar}.{key} must be a whole number from 1 to 5, got {score!r}")
    return score, note


# ---------------------------------------------------------------------------
# Scoring
# ---------------------------------------------------------------------------


def score_use_case(data: dict) -> Result:
    source = data.get("_source", "<input>")
    name = str(data.get("name") or "").strip()
    if not name:
        raise ScorecardError(f"{source}: 'name' is required")

    pillar_scores: dict[str, float] = {}
    all_criteria: list[tuple[str, str, int, str]] = []
    for pkey, pillar in PILLARS.items():
        values = []
        for ckey in pillar["criteria"]:
            score, note = _criterion(data, pkey, ckey, source)
            values.append(score)
            all_criteria.append((pkey, ckey, score, note))
        pillar_scores[pkey] = round(sum(values) / len(values), 2)

    weighted = round(sum(pillar_scores[p] * PILLARS[p]["weight"] for p in PILLARS), 2)

    if weighted >= GO_THRESHOLD:
        decision = "Go"
    elif weighted >= PILOT_THRESHOLD:
        decision = "Pilot"
    else:
        decision = "Park"
    reasons = [f"Weighted score {weighted:.2f} on a 1-5 scale."]

    # Hard gates: a high average can't hide a blocking weakness.
    def gate(level: str, why: str) -> None:
        nonlocal decision
        reasons.append(f"Gate: {why} Best possible decision: {level}.")
        if DECISION_RANK[decision] < DECISION_RANK[level]:
            decision = level

    scores = {(p, c): s for p, c, s, _ in all_criteria}
    if scores[("value", "measurability")] <= 2:
        gate("Pilot", "no clear baseline or metric, so the P&L impact can't be proven yet.")
    if any(s == 1 for (p, _), s in scores.items() if p == "risk"):
        gate("Pilot", "a risk criterion is scored 1 and needs a mitigation first.")
    if scores[("adoption", "executive_sponsor")] == 1:
        gate("Park", "no executive sponsor, so no one owns the outcome.")
    weak_pillars = [PILLARS[p]["label"] for p, s in pillar_scores.items() if s < 2.0]
    if weak_pillars:
        gate("Park", f"pillar average below 2.0 ({', '.join(weak_pillars)}).")

    weakest = sorted((c for c in all_criteria if c[2] <= 3), key=lambda c: (c[2], -PILLARS[c[0]]["weight"]))[
        :3
    ]

    return Result(
        name=name,
        owner=str(data.get("owner") or "Unassigned"),
        summary=str(data.get("summary") or "").strip(),
        source=source,
        pillar_scores=pillar_scores,
        weighted=weighted,
        decision=decision,
        reasons=reasons,
        weakest=weakest,
        known_risks=[str(r) for r in (data.get("known_risks") or [])],
    )


def rank(results: list[Result]) -> list[Result]:
    return sorted(results, key=lambda r: (DECISION_RANK[r.decision], -r.weighted, r.name))


# ---------------------------------------------------------------------------
# Output
# ---------------------------------------------------------------------------


def format_table(results: list[Result]) -> str:
    headers = ["#", "Use case", "Decision", "Score"] + [PILLARS[p]["label"] for p in PILLARS]
    rows = [
        [str(i), r.name, r.decision, f"{r.weighted:.2f}"] + [f"{r.pillar_scores[p]:.2f}" for p in PILLARS]
        for i, r in enumerate(results, 1)
    ]
    widths = [max(len(x) for x in col) for col in zip(headers, *rows, strict=True)]

    def line(cells: list[str]) -> str:
        return "  ".join(c.ljust(w) for c, w in zip(cells, widths, strict=True)).rstrip()

    out = [line(headers), line(["-" * w for w in widths])]
    out += [line(r) for r in rows]
    return "\n".join(out)


def format_summary(r: Result) -> str:
    lines = [
        f"# {r.name}",
        "",
        f"**Decision: {r.decision}** · weighted score {r.weighted:.2f} / 5 · owner: {r.owner}",
        "",
    ]
    if r.summary:
        lines += [r.summary, ""]
    lines += ["## Scores", "", "| Pillar | Weight | Score |", "| --- | --- | --- |"]
    for p, pillar in PILLARS.items():
        label = pillar["label"] + (" (5 = low risk)" if p == "risk" else "")
        lines.append(f"| {label} | {pillar['weight']:.0%} | {r.pillar_scores[p]:.2f} |")
    lines += ["", "## Why", ""] + [f"- {reason}" for reason in r.reasons]
    lines += ["", "## Weakest areas", ""]
    if r.weakest:
        for p, c, s, note in r.weakest:
            label = c.replace("_", " ").capitalize()
            detail = f": {note.rstrip('.')}." if note else "."
            lines.append(f"- **{label}** ({PILLARS[p]['label']}, {s}/5){detail}")
    else:
        lines.append("- No criterion scored 3 or lower.")
    if r.known_risks:
        lines += ["", "## Known risks", ""] + [f"- {k}" for k in r.known_risks]
    lines += ["", "## Next step", "", NEXT_STEPS[r.decision], ""]
    return "\n".join(lines)


def slug(name: str) -> str:
    keep = "".join(ch.lower() if ch.isalnum() else "-" for ch in name)
    return "-".join(part for part in keep.split("-") if part)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("files", nargs="+", type=Path, help="use-case YAML files")
    parser.add_argument("--summary-dir", type=Path, help="write one-page Markdown summaries here")
    parser.add_argument("--json", action="store_true", help="print results as JSON instead of a table")
    args = parser.parse_args(argv)

    try:
        results = rank([score_use_case(load_use_case(f)) for f in args.files])
    except (ScorecardError, OSError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1

    if args.json:
        print(json.dumps([r.__dict__ for r in results], indent=2))
    else:
        print(format_table(results))

    if args.summary_dir:
        args.summary_dir.mkdir(parents=True, exist_ok=True)
        for r in results:
            (args.summary_dir / f"{slug(r.name)}.md").write_text(format_summary(r), encoding="utf-8")
        noun = "summary" if len(results) == 1 else "summaries"
        print(f"\nWrote {len(results)} {noun} to {args.summary_dir}/", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())

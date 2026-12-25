#!/usr/bin/env python3
"""Model the ROI of an enterprise AI use case: benefit range, costs, payback.

Usage:
    python roi.py examples/support-reply-drafting.yaml
    python roi.py examples/*.yaml --summary-dir summaries
    python roi.py my-use-case.yaml --json

Each use case is a YAML file (see template.yaml). The model works from a
measured baseline (volume x time x cost), applies a low / base / high
improvement, ramps adoption by year, discounts for how much saved time
really turns into money, and subtracts one-time and running costs. It
reports NPV, ROI and payback per scenario, plus suggested scores for the
use-case scorecard.
"""

from __future__ import annotations

import argparse
import json
import sys
from dataclasses import asdict, dataclass
from pathlib import Path

import yaml

SCENARIOS = ("low", "base", "high")

# Suggested scorecard scores. Tune these bands to the size of your business:
# a $200K annual net benefit is a 4 for a mid-size company, a 2 for a global one.
IMPACT_BANDS = [(0, 1), (50_000, 2), (150_000, 3), (500_000, 4)]  # (below this net/yr, score); else 5
RUN_COST_BANDS = [(0.2, 5), (0.4, 4), (0.6, 3), (1.0, 2)]  # (run cost / benefit at or below, score); else 1


class RoiError(ValueError):
    """Raised when a use-case file is missing data or has invalid values."""


@dataclass
class YearResult:
    year: int
    adoption: float
    hours_saved: float
    benefit: float
    run_cost: float
    net: float


@dataclass
class ScenarioResult:
    scenario: str
    improvement: float
    one_time_cost: float
    years: list[YearResult]
    total_benefit: float
    total_cost: float
    npv: float
    roi: float
    payback_months: float | None


@dataclass
class Result:
    name: str
    owner: str
    source: str
    horizon_years: int
    scenarios: dict[str, ScenarioResult]
    impact_score: int
    run_cost_score: int
    break_even_improvement: float | None
    assumptions: list[str]


# ---------------------------------------------------------------------------
# Loading and validation
# ---------------------------------------------------------------------------


def load_use_case(path: Path) -> dict:
    try:
        data = yaml.safe_load(path.read_text(encoding="utf-8"))
    except yaml.YAMLError as exc:
        raise RoiError(f"{path}: not valid YAML ({exc})") from exc
    if not isinstance(data, dict):
        raise RoiError(f"{path}: expected a mapping at the top level")
    data["_source"] = str(path)
    return data


def _number(
    data: dict, dotted: str, source: str, *, minimum: float = 0, maximum: float | None = None
) -> float:
    node: object = data
    for part in dotted.split("."):
        if not isinstance(node, dict) or part not in node:
            raise RoiError(f"{source}: missing '{dotted}'")
        node = node[part]
    if isinstance(node, bool) or not isinstance(node, (int, float)):
        raise RoiError(f"{source}: '{dotted}' must be a number, got {node!r}")
    if node < minimum or (maximum is not None and node > maximum):
        upper = f" and at most {maximum}" if maximum is not None else ""
        raise RoiError(f"{source}: '{dotted}' must be at least {minimum}{upper}, got {node}")
    return float(node)


# ---------------------------------------------------------------------------
# The model
# ---------------------------------------------------------------------------


def _payback_months(one_time: float, nets: list[float]) -> float | None:
    """Months until cumulative cash turns positive, assuming even cash within a year."""
    cumulative = -one_time
    if cumulative >= 0:
        return 0.0
    for i, net in enumerate(nets):
        if net > 0 and cumulative + net >= 0:
            return round(12 * i + 12 * (-cumulative / net), 1)
        cumulative += net
    return None


def _band(value: float, bands: list[tuple[float, int]], above: int, *, below: bool) -> int:
    for limit, score in bands:
        if (value < limit) if below else (value <= limit):
            return score
    return above


def model_use_case(data: dict) -> Result:
    source = data.get("_source", "<input>")
    name = str(data.get("name") or "").strip()
    if not name:
        raise RoiError(f"{source}: 'name' is required")

    horizon_value = _number(data, "horizon_years", source, minimum=1, maximum=10)
    if not horizon_value.is_integer():
        raise RoiError(f"{source}: 'horizon_years' must be a whole number of years, got {horizon_value:g}")
    horizon = int(horizon_value)
    rate = _number(data, "discount_rate", source, maximum=1)
    volume = _number(data, "baseline.volume_per_year", source)
    minutes = _number(data, "baseline.minutes_per_unit", source)
    hourly = _number(data, "baseline.loaded_cost_per_hour", source)
    realization = _number(data, "realization", source, maximum=1)

    improvements = {s: _number(data, f"improvement.{s}", source, maximum=1) for s in SCENARIOS}
    if not improvements["low"] <= improvements["base"] <= improvements["high"]:
        raise RoiError(f"{source}: improvement must satisfy low <= base <= high")

    adoption = data.get("adoption")
    if not isinstance(adoption, list) or not adoption:
        raise RoiError(f"{source}: 'adoption' must be a list of yearly shares, e.g. [0.5, 0.8, 0.9]")
    for i, a in enumerate(adoption):
        if isinstance(a, bool) or not isinstance(a, (int, float)) or not 0 <= a <= 1:
            raise RoiError(f"{source}: adoption year {i + 1} must be between 0 and 1, got {a!r}")
    if len(adoption) > horizon:
        raise RoiError(
            f"{source}: 'adoption' lists {len(adoption)} years but horizon_years is {horizon}; "
            "remove the extra years or raise the horizon"
        )
    # Hold the last year's adoption flat for any remaining years.
    ramp = [float(adoption[min(i, len(adoption) - 1)]) for i in range(horizon)]

    one_time = _number(data, "costs.build_one_time", source) + _number(data, "costs.change_one_time", source)
    per_unit = _number(data, "costs.model_cost_per_unit", source)
    fixed_run = _number(data, "costs.platform_per_year", source) + _number(
        data, "costs.people_per_year", source
    )

    other = 0.0
    for item in data.get("other_annual_benefits") or []:
        if not isinstance(item, dict) or "amount" not in item:
            raise RoiError(f"{source}: each other_annual_benefits entry needs a name and an amount")
        other += _number(item, "amount", source)

    def run(scenario: str, improvement: float) -> ScenarioResult:
        years = []
        for i, share in enumerate(ramp):
            units = volume * share
            hours = units * minutes * improvement / 60
            benefit = hours * hourly * realization + other * share
            run_cost = units * per_unit + fixed_run
            years.append(
                YearResult(
                    i + 1, share, round(hours), round(benefit), round(run_cost), round(benefit - run_cost)
                )
            )
        nets = [y.benefit - y.run_cost for y in years]
        npv = -one_time + sum(n / (1 + rate) ** (i + 1) for i, n in enumerate(nets))
        total_benefit = sum(y.benefit for y in years)
        total_cost = one_time + sum(y.run_cost for y in years)
        return ScenarioResult(
            scenario=scenario,
            improvement=improvement,
            one_time_cost=round(one_time),
            years=years,
            total_benefit=round(total_benefit),
            total_cost=round(total_cost),
            npv=round(npv),
            roi=round((total_benefit - total_cost) / total_cost, 3) if total_cost else 0.0,
            payback_months=_payback_months(one_time, nets),
        )

    scenarios = {s: run(s, imp) for s, imp in improvements.items()}

    # NPV is linear in the improvement, so two points give the break-even exactly.
    npv_at_zero = run("zero", 0.0).npv
    slope = run("full", 1.0).npv - npv_at_zero
    break_even = None
    if slope > 0:
        candidate = -npv_at_zero / slope
        break_even = round(max(candidate, 0.0), 3) if candidate <= 1 else None

    steady = scenarios["base"].years[-1]
    ratio = steady.run_cost / steady.benefit if steady.benefit > 0 else float("inf")
    return Result(
        name=name,
        owner=str(data.get("owner") or "Unassigned"),
        source=source,
        horizon_years=horizon,
        scenarios=scenarios,
        impact_score=_band(steady.net, IMPACT_BANDS, 5, below=True),
        run_cost_score=_band(ratio, RUN_COST_BANDS, 1, below=False),
        break_even_improvement=break_even,
        assumptions=[str(a) for a in (data.get("assumptions") or [])],
    )


# ---------------------------------------------------------------------------
# Output
# ---------------------------------------------------------------------------


def money(value: float) -> str:
    sign = "-" if value < 0 else ""
    value = abs(value)
    if value >= 1_000_000:
        return f"{sign}${value / 1_000_000:.2f}M"
    if value >= 1_000:
        return f"{sign}${value / 1_000:.0f}K"
    return f"{sign}${value:.0f}"


def payback(months: float | None, horizon: int) -> str:
    return f"{months:.0f} mo" if months is not None else f"> {horizon} yr"


def format_table(results: list[Result]) -> str:
    lines = []
    for r in results:
        be = f"{r.break_even_improvement:.0%}" if r.break_even_improvement is not None else "not reachable"
        lines.append(
            f"{r.name}  (break-even improvement: {be}; "
            f"scorecard: business_impact={r.impact_score}, run_cost={r.run_cost_score})"
        )
        lines.append(
            f"  {'Scenario':<9}{'Improve':>9}{'NPV':>11}{'ROI':>8}{'Payback':>10}"
            f"{'Net/yr at steady state':>25}"
        )
        for s in r.scenarios.values():
            lines.append(
                f"  {s.scenario:<9}{s.improvement:>9.0%}{money(s.npv):>11}{s.roi:>8.0%}"
                f"{payback(s.payback_months, r.horizon_years):>10}{money(s.years[-1].net):>25}"
            )
        lines.append("")
    return "\n".join(lines).rstrip()


def format_summary(r: Result) -> str:
    base = r.scenarios["base"]
    lines = [
        f"# ROI: {r.name}",
        "",
        f"**Base case:** NPV {money(base.npv)} over {r.horizon_years} years · ROI {base.roi:.0%} · "
        f"payback {payback(base.payback_months, r.horizon_years)} · owner: {r.owner}",
        "",
        (
            f"**Break-even:** the use case pays back within {r.horizon_years} years if it saves at least "
            f"**{r.break_even_improvement:.0%}** of the baseline time per unit. "
            "That is the number the pilot has to beat."
            if r.break_even_improvement is not None
            else f"**Break-even:** not reachable within {r.horizon_years} years at any improvement level."
        ),
        "",
        "## Scenarios",
        "",
        "| Scenario | Improvement | NPV | ROI | Payback | Net per year at steady state |",
        "| --- | --- | --- | --- | --- | --- |",
    ]
    for s in r.scenarios.values():
        lines.append(
            f"| {s.scenario.capitalize()} | {s.improvement:.0%} | {money(s.npv)} | {s.roi:.0%} | "
            f"{payback(s.payback_months, r.horizon_years)} | {money(s.years[-1].net)} |"
        )
    lines += [
        "",
        f"## Base case by year (one-time cost {money(base.one_time_cost)} in year 0)",
        "",
        "| Year | Adoption | Hours saved | Benefit | Run cost | Net |",
        "| --- | --- | --- | --- | --- | --- |",
    ]
    for y in base.years:
        lines.append(
            f"| {y.year} | {y.adoption:.0%} | {y.hours_saved:,} | {money(y.benefit)} | "
            f"{money(y.run_cost)} | {money(y.net)} |"
        )
    lines += [
        "",
        "## Scorecard inputs",
        "",
        f"- **Business impact:** {r.impact_score}/5, from base-case net benefit at steady state.",
        f"- **Run cost:** {r.run_cost_score}/5, from run cost as a share of benefit at steady state.",
    ]
    if r.assumptions:
        lines += ["", "## Assumptions to validate in the pilot", ""] + [f"- {a}" for a in r.assumptions]
    low = r.scenarios["low"]
    if low.npv < 0:
        lines += [
            "",
            "## Watch out",
            "",
            f"The low case loses money (NPV {money(low.npv)}). Scale only after the pilot shows an "
            "improvement above break-even.",
        ]
    lines.append("")
    return "\n".join(lines)


def slug(name: str) -> str:
    keep = "".join(ch.lower() if ch.isalnum() else "-" for ch in name)
    return "-".join(part for part in keep.split("-") if part)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("files", nargs="+", type=Path, help="use-case YAML files")
    parser.add_argument("--summary-dir", type=Path, help="write one-page Markdown summaries here")
    parser.add_argument("--json", action="store_true", help="print results as JSON instead of tables")
    args = parser.parse_args(argv)

    try:
        results = [model_use_case(load_use_case(f)) for f in args.files]
    except (RoiError, OSError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1

    if args.json:
        print(json.dumps([asdict(r) for r in results], indent=2))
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

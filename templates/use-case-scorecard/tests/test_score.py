"""Tests for the use-case scorecard."""

import sys
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(ROOT))

import score  # noqa: E402

EXAMPLES = sorted((ROOT / "examples").glob("*.yaml"))


def make_case(default=4, **overrides):
    """Build a use case with every criterion at `default`, then apply overrides like risk__error_impact=1."""
    scores = {
        p: {c: {"score": default, "evidence": "test"} for c in pillar["criteria"]}
        for p, pillar in score.PILLARS.items()
    }
    for key, value in overrides.items():
        pillar, criterion = key.split("__")
        scores[pillar][criterion]["score"] = value
    return {"name": "Test case", "owner": "Owner", "scores": scores}


def test_weights_sum_to_one():
    assert sum(p["weight"] for p in score.PILLARS.values()) == pytest.approx(1.0)


def test_feasibility_includes_run_cost():
    assert "run_cost" in score.PILLARS["feasibility"]["criteria"]


def test_examples_produce_expected_decisions():
    results = {r.name: r.decision for r in (score.score_use_case(score.load_use_case(p)) for p in EXAMPLES)}
    assert results == {
        "Support reply drafting": "Go",
        "Contract clause review": "Pilot",
        "Autonomous pricing agent": "Park",
    }


def test_template_is_rejected_until_filled_in():
    with pytest.raises(score.ScorecardError):
        score.score_use_case(score.load_use_case(ROOT / "template.yaml"))


def test_all_fours_is_go():
    r = score.score_use_case(make_case(4))
    assert r.weighted == 4.0
    assert r.decision == "Go"


def test_thresholds():
    assert score.score_use_case(make_case(3)).decision == "Pilot"
    assert score.score_use_case(make_case(2)).decision == "Park"


def test_low_measurability_caps_at_pilot():
    r = score.score_use_case(make_case(5, value__measurability=2))
    assert r.decision == "Pilot"
    assert any("baseline" in reason for reason in r.reasons)


def test_risk_scored_one_caps_at_pilot():
    assert score.score_use_case(make_case(5, risk__error_impact=1)).decision == "Pilot"


def test_no_sponsor_parks_even_with_high_scores():
    assert score.score_use_case(make_case(5, adoption__executive_sponsor=1)).decision == "Park"


def test_gates_never_raise_a_decision():
    r = score.score_use_case(make_case(2, value__measurability=1))
    assert r.decision == "Park"


@pytest.mark.parametrize("bad", [0, 6, 3.5, "4", True, None])
def test_invalid_scores_are_rejected(bad):
    case = make_case(4)
    case["scores"]["value"]["business_impact"]["score"] = bad
    with pytest.raises(score.ScorecardError):
        score.score_use_case(case)


def test_missing_criterion_is_rejected():
    case = make_case(4)
    del case["scores"]["risk"]["regulatory_exposure"]
    with pytest.raises(score.ScorecardError, match="risk.regulatory_exposure"):
        score.score_use_case(case)


def test_bare_integer_scores_are_accepted():
    case = make_case(4)
    case["scores"]["value"]["strategic_fit"] = 5
    assert score.score_use_case(case).pillar_scores["value"] == pytest.approx(4.33)


def test_weakest_areas_are_lowest_scores_first():
    r = score.score_use_case(make_case(4, feasibility__integration=3, risk__error_impact=2))
    assert [(p, c) for p, c, _, _ in r.weakest] == [("risk", "error_impact"), ("feasibility", "integration")]


def test_ranking_orders_by_decision_then_score():
    a = score.score_use_case(make_case(5) | {"name": "A"})
    b = score.score_use_case(make_case(4) | {"name": "B"})
    c = score.score_use_case(make_case(2) | {"name": "C"})
    assert [r.name for r in score.rank([c, b, a])] == ["A", "B", "C"]


def test_cli_writes_summaries(tmp_path, capsys):
    assert score.main([*map(str, EXAMPLES), "--summary-dir", str(tmp_path)]) == 0
    table = capsys.readouterr().out
    assert table.index("Support reply drafting") < table.index("Autonomous pricing agent")
    summary = (tmp_path / "contract-clause-review.md").read_text()
    assert "**Decision: Pilot**" in summary
    assert "## Weakest areas" in summary


def test_cli_reports_errors_without_traceback(tmp_path, capsys):
    bad = tmp_path / "bad.yaml"
    bad.write_text("name: Bad\nscores: {}\n")
    assert score.main([str(bad)]) == 1
    assert "error:" in capsys.readouterr().err

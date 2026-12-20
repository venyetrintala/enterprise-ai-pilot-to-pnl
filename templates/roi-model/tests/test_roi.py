"""Tests for the ROI model."""

import copy
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import roi  # noqa: E402

EXAMPLE = ROOT / "examples" / "support-reply-drafting.yaml"

BASE_CASE = {
    "name": "Test",
    "horizon_years": 1,
    "discount_rate": 0.0,
    "baseline": {"volume_per_year": 6000, "minutes_per_unit": 10, "loaded_cost_per_hour": 60},
    "improvement": {"low": 0.1, "base": 0.5, "high": 0.9},
    "adoption": [1.0],
    "realization": 1.0,
    "costs": {
        "build_one_time": 10000,
        "change_one_time": 0,
        "model_cost_per_unit": 0.0,
        "platform_per_year": 0,
        "people_per_year": 0,
    },
}


def case(**changes):
    data = copy.deepcopy(BASE_CASE)
    for dotted, value in changes.items():
        node = data
        *path, last = dotted.split("__")
        for part in path:
            node = node[part]
        node[last] = value
    return data


def test_hand_calculated_case():
    # 6,000 units x 10 min x 50% = 500 hours x $60 = $30,000 benefit; minus $10,000 build.
    base = roi.model_use_case(case()).scenarios["base"]
    assert base.years[0].hours_saved == 500
    assert base.years[0].benefit == 30_000
    assert base.npv == 20_000
    assert base.roi == pytest.approx(2.0)
    assert base.payback_months == pytest.approx(4.0)


def test_break_even_is_where_npv_is_zero():
    # Benefit = 60,000 x improvement; build cost 10,000 -> break-even at 1/6.
    r = roi.model_use_case(case())
    assert r.break_even_improvement == pytest.approx(1 / 6, abs=0.001)


def test_break_even_unreachable_when_costs_exceed_any_benefit():
    r = roi.model_use_case(case(costs__build_one_time=1_000_000))
    assert r.break_even_improvement is None


def test_realization_and_adoption_scale_the_benefit():
    full = roi.model_use_case(case()).scenarios["base"].years[0].benefit
    half = roi.model_use_case(case(realization=0.5, adoption=[0.5])).scenarios["base"].years[0].benefit
    assert half == full / 4


def test_adoption_holds_last_value_for_later_years():
    r = roi.model_use_case(case(horizon_years=3, adoption=[0.4, 0.8]))
    assert [y.adoption for y in r.scenarios["base"].years] == [0.4, 0.8, 0.8]


def test_discounting_lowers_npv():
    undiscounted = roi.model_use_case(case(horizon_years=3)).scenarios["base"].npv
    discounted = roi.model_use_case(case(horizon_years=3, discount_rate=0.1)).scenarios["base"].npv
    assert discounted < undiscounted


def test_no_payback_inside_horizon():
    r = roi.model_use_case(case(costs__build_one_time=500_000))
    assert r.scenarios["base"].payback_months is None


def test_run_costs_reduce_net_benefit():
    r = roi.model_use_case(case(costs__model_cost_per_unit=1.0, costs__people_per_year=4000))
    assert r.scenarios["base"].years[0].net == 30_000 - 6_000 - 4_000


def test_scenarios_must_be_ordered():
    with pytest.raises(roi.RoiError, match="low <= base <= high"):
        roi.model_use_case(case(improvement={"low": 0.5, "base": 0.2, "high": 0.9}))


@pytest.mark.parametrize(
    "change",
    [
        {"realization": 1.5},
        {"discount_rate": -0.1},
        {"adoption": []},
        {"adoption": [0.5, 2]},
        {"baseline__volume_per_year": "lots"},
        {"horizon_years": 0},
        {"horizon_years": 2.5},
        {"adoption": [0.5, 0.8]},
    ],
)
def test_invalid_inputs_are_rejected(change):
    with pytest.raises(roi.RoiError):
        roi.model_use_case(case(**change))


def test_missing_field_names_the_field():
    data = case()
    del data["costs"]["platform_per_year"]
    with pytest.raises(roi.RoiError, match="costs.platform_per_year"):
        roi.model_use_case(data)


def test_template_is_rejected_until_filled_in():
    with pytest.raises(roi.RoiError):
        roi.model_use_case(roi.load_use_case(ROOT / "template.yaml"))


def test_example_matches_published_summary():
    r = roi.model_use_case(roi.load_use_case(EXAMPLE))
    base = r.scenarios["base"]
    assert base.npv == pytest.approx(179_000, abs=1_000)
    assert base.payback_months == pytest.approx(19.5, abs=0.5)
    assert r.scenarios["low"].npv < 0 < r.scenarios["high"].npv
    assert r.break_even_improvement == pytest.approx(0.17, abs=0.01)
    assert (r.impact_score, r.run_cost_score) == (4, 4)


def test_scores_follow_the_bands():
    assert roi._band(-1, roi.IMPACT_BANDS, 5, below=True) == 1
    assert roi._band(200_000, roi.IMPACT_BANDS, 5, below=True) == 4
    assert roi._band(2_000_000, roi.IMPACT_BANDS, 5, below=True) == 5
    assert roi._band(0.1, roi.RUN_COST_BANDS, 1, below=False) == 5
    assert roi._band(1.5, roi.RUN_COST_BANDS, 1, below=False) == 1


def test_cli_writes_summary(tmp_path, capsys):
    assert roi.main([str(EXAMPLE), "--summary-dir", str(tmp_path)]) == 0
    assert "break-even improvement: 17%" in capsys.readouterr().out
    summary = (tmp_path / "support-reply-drafting.md").read_text()
    assert "**Break-even:**" in summary
    assert "## Assumptions to validate in the pilot" in summary


def test_cli_reports_errors_without_traceback(tmp_path, capsys):
    bad = tmp_path / "bad.yaml"
    bad.write_text("name: Bad\n")
    assert roi.main([str(bad)]) == 1
    assert "error:" in capsys.readouterr().err

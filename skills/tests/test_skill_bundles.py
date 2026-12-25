"""Checks that bundled skills stay valid and in sync with the repo's tools."""

import subprocess
import sys
from pathlib import Path

import yaml

REPO = Path(__file__).resolve().parents[2]
SKILL = REPO / "skills" / "ai-use-case-review"


def test_bundled_scripts_match_the_repo_tools():
    pairs = [
        (SKILL / "scripts" / "score.py", REPO / "templates" / "use-case-scorecard" / "score.py"),
        (SKILL / "scripts" / "roi.py", REPO / "templates" / "roi-model" / "roi.py"),
    ]
    for bundled, source in pairs:
        assert bundled.read_text() == source.read_text(), (
            f"{bundled.relative_to(REPO)} is out of date; copy {source.relative_to(REPO)} over it"
        )


def test_skill_md_has_valid_frontmatter():
    text = (SKILL / "SKILL.md").read_text()
    assert text.startswith("---\n")
    meta = yaml.safe_load(text.split("---\n")[1])
    assert meta["name"] == SKILL.name
    assert 50 < len(meta["description"]) <= 1024


def test_files_named_in_skill_md_exist():
    text = (SKILL / "SKILL.md").read_text()
    for rel in [
        "scripts/roi.py",
        "scripts/score.py",
        "references/scorecard.md",
        "assets/roi-template.yaml",
        "assets/scorecard-template.yaml",
        "examples/support-reply-drafting-review.md",
    ]:
        assert rel in text
        assert (SKILL / rel).exists(), rel


def test_bundled_scripts_run_standalone(tmp_path):
    roi_input = REPO / "templates" / "roi-model" / "examples" / "support-reply-drafting.yaml"
    card_input = REPO / "templates" / "use-case-scorecard" / "examples" / "support-reply-drafting.yaml"
    roi = subprocess.run(
        [sys.executable, str(SKILL / "scripts" / "roi.py"), str(roi_input)],
        capture_output=True,
        text=True,
        check=True,
        cwd=tmp_path,
    )
    assert "break-even improvement: 17%" in roi.stdout
    card = subprocess.run(
        [
            sys.executable,
            str(SKILL / "scripts" / "score.py"),
            str(card_input),
            "--summary-dir",
            str(tmp_path),
        ],
        capture_output=True,
        text=True,
        check=True,
        cwd=tmp_path,
    )
    assert "Go" in card.stdout
    assert (tmp_path / "support-reply-drafting.md").exists()


def test_bundled_templates_are_unfilled():
    # The templates must fail validation until a user fills them in.
    for name in ["roi-template.yaml", "scorecard-template.yaml"]:
        data = yaml.safe_load((SKILL / "assets" / name).read_text())
        assert data["name"] == ""

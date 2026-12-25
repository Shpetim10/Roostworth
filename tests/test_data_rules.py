"""Rules about data that must hold from the first day."""

import json
from pathlib import Path

KEYS = {"id", "country", "city", "folder", "listings", "calendar", "last_month", "url", "licence"}


def test_sources_are_complete():
    sources = json.loads(Path("data/sources.json").read_text(encoding="utf-8"))
    ids = [source["id"] for source in sources]
    assert len(ids) == len(set(ids))
    for source in sources:
        assert set(source) == KEYS
        assert source["folder"].startswith("downloads/"), "originals stay out of Git"


def test_models_never_read_made_up_data():
    files = [Path("train.py"), Path("tune.py"), *Path("ml").glob("*.py")]
    for file in files:
        text = file.read_text(encoding="utf-8")
        for folder in ("api/examples", "public/example"):
            assert folder not in text, f"{file} mentions made-up data"

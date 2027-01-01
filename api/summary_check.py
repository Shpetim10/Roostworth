"""Ask the AI for 40 real summaries, of 20 flats in both languages, so that people can read them.

python -m api.summary_check    takes about 8 minutes and needs the key in .env

It uses 40 of our 100 questions a day. Run it again after changing a template or the question to the AI.

Input: docs/summary-check.json. The flats, costs and some rents are invented. Price and nights come from our
saved models, and the money from web/lib/finance.ts.
Output: docs/summary-check.md.
"""

import asyncio
import json
from pathlib import Path
from typing import NamedTuple

from api.explain import Explainer, fill_template, list_facts, load_explainer
from api.schemas import ExplainRequest

ROOT = Path(__file__).resolve().parents[1]
INPUTS = ROOT / "docs/summary-check.json"
PAGE = ROOT / "docs/summary-check.md"
LANGUAGES = {"en": "English", "sq": "Albanian"}
PAUSE = 12  # seconds. Groq allows 8,000 tokens a minute, and one question takes about 1,300

INTRODUCTION = """\
# 40 summaries to read

Written by `python -m api.summary_check`. The flats, costs and some rents are invented. Price and nights come
from our saved models, and the money from `web/lib/finance.ts`.

**How to read them:** compare each text with the input above it. Our check proves that every number exists,
not that the sentence uses it correctly. Look for a number with the wrong meaning, a wrong winner, and
anything the input does not say. Is more than one misleading? Then the app uses only the standard text
(task 71).
"""


class Summary(NamedTuple):
    request: ExplainRequest
    text: str
    refused: str | None  # why the owner gets the standard text


async def summarise(explainer: Explainer, inputs: list[dict], pause: float = PAUSE) -> list[Summary]:
    """Every flat in every language, one after the other."""
    summaries = []
    for numbers in inputs:
        for language in LANGUAGES:
            request = ExplainRequest(**numbers, language=language)
            try:
                summaries.append(Summary(request, await explainer.ask(request), None))
            except Exception as error:
                reason = str(error) if type(error) is ValueError else type(error).__name__
                summaries.append(Summary(request, fill_template(request), reason))
            await asyncio.sleep(pause)
    return summaries


def write_page(summaries: list[Summary], model: str) -> str:
    """Each flat with its input, then the text in both languages."""
    written = sum(summary.refused is None for summary in summaries)
    parts = [
        INTRODUCTION,
        f"**{written} of {len(summaries)}** are by the AI (`{model}`), the others are our standard text.",
    ]
    for place, summary in enumerate(summaries):
        language = summary.request.language
        if place % len(LANGUAGES) == 0:
            facts = list_facts(summary.request).splitlines()
            parts += [f"## {place // len(LANGUAGES) + 1}. {facts[0].removeprefix('Flat: ')}"]
            parts += ["\n".join(f"- {fact}" for fact in facts[1:])]
        by = f"standard text, because: {summary.refused}" if summary.refused else "by the AI"
        parts.append(f"**{LANGUAGES[language]}, {by}**\n\n{summary.text}")
    return "\n\n".join(part.strip() for part in parts) + "\n"


if __name__ == "__main__":
    flats = json.loads(INPUTS.read_text(encoding="utf-8"))
    explainer = load_explainer()
    if explainer.client is None:
        raise SystemExit("There is no LLM_MODEL or LLM_API_KEY in .env")
    page = write_page(asyncio.run(summarise(explainer, flats)), explainer.client.model)
    PAGE.write_text(page, encoding="utf-8")
    print(
        f"{PAGE.relative_to(ROOT)}:", next(line for line in page.splitlines() if " are by the AI (" in line)
    )

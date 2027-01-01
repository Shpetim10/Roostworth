"""Put the finished numbers of one flat into three or four sentences, in English or Albanian.

An AI model at Groq only chooses the words. It is sent nothing but the numbers and options of ExplainRequest.
Python then compares every number in its text with the numbers it was sent. One unknown number, and the text
is thrown away. So is a text with another winner than the app, a promise, advice or a lost warning. Then our
own text from api/templates/ is filled in, which needs no internet. The same happens after 6 seconds, on any
error, and without a key.

The check proves that a number exists, not that the sentence uses it correctly. People read for that.
"""

import asyncio
import logging
import os
import re
import time
from collections.abc import Iterator
from decimal import ROUND_HALF_UP, Decimal
from functools import lru_cache
from pathlib import Path
from typing import Literal, NamedTuple

import httpx

from api.schemas import ExplainRequest

ROOT = Path(__file__).resolve().parents[1]
TEMPLATES = Path(__file__).parent / "templates"
URL = "https://api.groq.com/openai/v1/chat/completions"
SECONDS = 6  # then the owner gets the standard text
MOST_TOKENS = 1500  # with what the model thinks before it writes

# uvicorn shows this one in the terminal. Nothing from the request or the answer is ever logged.
log = logging.getLogger("uvicorn.error")


# The numbers


class Number(NamedTuple):
    """One finished number and what it counts."""

    name: str
    part: Literal["low", "likely", "high"]
    unit: Literal["euros", "percent", "years", "bedrooms"]
    value: Decimal


DECIMALS = {"euros": 0, "percent": 0, "years": 1, "bedrooms": 0}  # as on the screen
UNITS = {
    "bedrooms": "bedrooms",
    "nights": "percent",
    "break_even_nights": "percent",
    "airbnb_payback_years": "years",
    "rent_payback_years": "years",
}  # all others are euros
PREDICTED = ["rate", "nights", "income", "airbnb_profit"]  # shown only with their range
PROFITS = ["airbnb_profit", "rent_profit"]


def numbers_of(request: ExplainRequest) -> list[Number]:
    """All numbers that a summary of this request may contain."""
    found = []
    for name, value in request:
        # Above every night of the year, the number only means "never".
        never = name == "break_even_nights" and value is not None and value >= 1
        if value is None or never or isinstance(value, str | bool):
            continue
        unit = UNITS.get(name, "euros")
        parts = value.model_dump() if name in PREDICTED else {"likely": value}
        for part, number in parts.items():
            times = 100 if unit == "percent" else 1
            found.append(Number(name, part, unit, Decimal(str(number)) * times))
    return found


def rounded(value: Decimal, step: Decimal) -> Decimal:
    """To the nearest multiple of a step, as people round: 0.5 goes up."""
    return (value / step).quantize(Decimal(1), ROUND_HALF_UP) * step


def write_number(value: Decimal, unit: str, language: str) -> str:
    """The same spelling as web/lib/format.ts: €5,700 and 5.5 in English, 5.700 € and 5,5 in Albanian."""
    value = rounded(value, Decimal(1).scaleb(-DECIMALS[unit]))
    text = f"{abs(value):,.{DECIMALS[unit]}f}"
    sign = "-" if value < 0 else ""
    if language == "sq":
        text = text.translate(str.maketrans(",.", ".,"))
    if unit == "euros":
        return f"{sign}€{text}" if language == "en" else f"{sign}{text}\u00a0€"
    return f"{sign}{text}%" if unit == "percent" else f"{sign}{text}"


def written_numbers(request: ExplainRequest) -> dict[str, str]:
    """Every number as text: "rate" is the likely price, "rate_low" and "rate_high" its range."""
    texts = {}
    for name, part, unit, value in numbers_of(request):
        if name == "profit_difference":  # who is ahead is said in words
            name, value = "difference", abs(value)
        key = name if part == "likely" else f"{name}_{part}"
        texts[key] = write_number(value, unit, request.language)
    return texts


# Our own text


@lru_cache
def read_template(language: str) -> dict[str, str]:
    lines = (TEMPLATES / f"{language}.txt").read_text(encoding="utf-8").splitlines()
    pairs = [line.split(":", 1) for line in lines if line.strip() and not line.startswith("#")]
    return {name.strip(): sentence.strip() for name, sentence in pairs}


def fill_template(request: ExplainRequest) -> str:
    """Three or four sentences that fit this flat."""
    sentences, numbers = read_template(request.language), written_numbers(request)
    homes = {0: "home_studio", 1: "home_one"}
    numbers["home"] = sentences[homes.get(request.bedrooms, "home_more")].format(**numbers)
    numbers["zone"] = sentences[f"zone_{request.distance_zone}"]

    compared = {"monthly_rent", "rent_profit", "difference"} <= set(numbers) and request.winner
    chosen = [
        "prediction",
        "income_loss" if request.airbnb_profit.likely < 0 else "income_profit",
        f"compare_{request.winner if compared else 'missing'}",
    ]
    if request.uncertain:
        chosen.append("uncertain")
    elif compared and request.break_even_nights is not None:
        chosen.append("break_even" if "break_even_nights" in numbers else "break_even_never")
    elif {"summer_income", "winter_income"} <= set(numbers):
        chosen.append("seasons")
    return " ".join(sentences[name].format(**numbers) for name in chosen)


# The check

NUMBER = re.compile(r"[0-9][0-9.,]*")
SPELLING = {
    "en": re.compile(r"(?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]+)(?:\.[0-9]+)?"),
    "sq": re.compile(r"(?:[0-9]{1,3}(?:\.[0-9]{3})+|[0-9]+)(?:,[0-9]+)?"),
}
MINUS = re.compile(r"(?:(?<![\w%€)])[-−]\s?€?|€\s?[-−])$")
UNIT_AFTER = {
    "euros": re.compile(r"\s?(?:€|euro|eur\b)", re.IGNORECASE),
    "percent": re.compile(r"\s?(?:%|per ?cent|për ?qind)", re.IGNORECASE),
    "years": re.compile(r"[\s-]?(?:years?|vjet|vite|viti?)\b", re.IGNORECASE),
    "bedrooms": re.compile(r"[\s-]?(?:bed|dhom)", re.IGNORECASE),
}
# A number in words could not be checked. "One" is left out, it is rarely meant as a number.
WORDS = {
    "en": r"two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|dozens?|hundreds?|thousands?|millions?"
    r"|half|halves|twice|doubles?|doubled|triples?|tripled|thirds?|quarters?",
    "sq": r"dy|tre|tri|katër|pesë|gjashtë|shtatë|tetë|nëntë|dhjetë|njëmbëdhjetë|dymbëdhjetë|qind|qindra"
    r"|mijë|mijëra|milion\w*|gjys[më]\w*|dyfish\w*|trefish\w*|çerek\w*",
}
# No promise and no advice.
FORBIDDEN = {
    "en": r"guarante\w*|you will|you['’]ll|should|must|recommend\w*|advis\w*|advice",
    "sq": r"garant\w*|do të (?:fito|ke)(?:ni|sh)|duhet|rekomando\w*|këshill\w*",
}
LOSS = {"en": r"loss|lose|loses|losing", "sq": r"humb\w*"}

# The warning that we know few flats nearby. It may not get lost, and may not be made up.
FEW_FLATS = {"en": r"few|fewer|uncertain|less certain", "sq": r"pak apartamente|pasigur\w*|sigurt\w*"}
# The winner is decided by the app. The text may only repeat it.
OPTION = re.compile(r"airbnb|tenant|qiramarr", re.IGNORECASE)
AHEAD = {"en": r"ahead|better|best|wins?|beats?", "sq": r"përpara|më (?:i|e) mirë|fiton"}
EQUAL = {"en": r"equal|equally|same", "sq": r"barabart\w*|njësoj|njëjt\w*"}
OTHER_LANGUAGE = {
    "en": r"rreth|dhe|për|në|vit|netë",
    "sq": r"about|would|the|and|of|year|night|nights|profit|range|ahead",
}


def _has(words: str, text: str) -> bool:
    return re.search(rf"\b(?:{words})\b", text, re.IGNORECASE) is not None


def _last_option(text: str) -> str | None:
    """The option a text names last: in "so the tenant is ahead by" the tenant."""
    named = OPTION.findall(text)
    return None if not named else "airbnb" if named[-1].lower() == "airbnb" else "tenant"


class Shown(NamedTuple):
    """A number in a text."""

    value: Decimal | None  # None if it is not spelled as the language does it
    unit: str | None  # None if no unit stands beside it
    minus: bool
    before: str  # the text before it


def numbers_in(text: str, language: str) -> Iterator[Shown]:
    for match in NUMBER.finditer(text):
        token = match.group().rstrip(".,")
        before, after = text[: match.start()], text[match.start() + len(token) :]
        glued = before[-1:].isalpha() or after[:1].isalpha()
        if glued or not SPELLING[language].fullmatch(token):
            yield Shown(None, None, False, before)
            continue
        if language == "sq":
            token = token.translate(str.maketrans(",.", ".,"))
        unit = "euros" if re.search(r"€\s?[-−]?$", before) else None
        unit = unit or next((name for name, sign in UNIT_AFTER.items() if sign.match(after)), None)
        yield Shown(Decimal(token.replace(",", "")), unit, MINUS.search(before) is not None, before)


def is_rounding_of(shown: Decimal, value: Decimal, unit: str) -> bool:
    """Is it this value, rounded as on the screen? More roughly only if the step is at most 5% of the value:
    10,439 may be 10,400, but not 10,000."""
    for power in range(-2, 5):
        step = Decimal(1).scaleb(power)
        fine = power <= -DECIMALS[unit] or step <= abs(value) * Decimal("0.05")
        if fine and shown == rounded(value, step):
            return True
    return False


def could_be(shown: Shown, number: Number) -> bool:
    """Without a minus, a number may also be the size of a loss."""
    if shown.value is None or shown.unit not in (None, number.unit):
        return False
    if shown.minus:
        return is_rounding_of(-shown.value, number.value, number.unit)
    return is_rounding_of(shown.value, abs(number.value), number.unit)


def find_problem(text: str, request: ExplainRequest) -> str | None:
    """Why this text may not be shown. None if it may."""
    return _word_problem(text, request) or _number_problem(text, request)


def _word_problem(text: str, request: ExplainRequest) -> str | None:
    language = request.language
    if not 3 <= len(re.findall(r"[.!?](?=\s|$)", text)) <= 4 or text[-1] not in ".!?":
        return "not three or four sentences"
    if re.search(r"[*_#`<>|{}\[\]]", text):
        return "not plain text"
    if _has(OTHER_LANGUAGE[language], text):
        return "words of the other language"
    if _has(FORBIDDEN[language], text):
        return "a promise or advice"
    if _has(FEW_FLATS[language], text) != request.uncertain:
        return "the warning about few flats is missing or made up"
    if request.winner is None and _has(AHEAD[language], text):
        return "a winner without a comparison"
    if request.winner == "about_equal" and not _has(EQUAL[language], text):
        return "the result is missing"
    return None


def _number_problem(text: str, request: ExplainRequest) -> str | None:
    language, known = request.language, numbers_of(request)
    if any(mark.isnumeric() and mark not in "0123456789" for mark in text):
        return "a number that is not written in digits"
    if _has(WORDS[language], re.sub("për qind", "%", text, flags=re.IGNORECASE)):
        return "a number in words"

    mentioned = []  # for each number in the text, all numbers it could be
    for shown in numbers_in(text, language):
        same = {number for number in known if could_be(shown, number)}
        if not same:
            return "an unknown number"
        mentioned.append(same)
        losses = [number.name in PROFITS and number.value < 0 for number in same]
        if all(losses) and not shown.minus and not _has(LOSS[language], text):
            return "a loss that is not called one"
        if {number.name for number in same} == {"profit_difference"}:
            if _last_option(shown.before) != request.winner:
                return "another winner than the app"

    given = {(number.name, number.part) for same in mentioned for number in same}
    if request.winner in ("airbnb", "tenant") and ("profit_difference", "likely") not in given:
        return "the result is missing"
    for name in PREDICTED:
        likely = any(
            {(number.name, number.part) for number in same} == {(name, "likely")} for same in mentioned
        )
        if likely and not {(name, "low"), (name, "high")} <= given:
            return "a prediction without its range"
    return None


# The question to the AI

INSTRUCTIONS = """\
You explain finished numbers to the owner of a flat in Tirana, Albania, who has no financial training. You get
the facts, and our standard text about them. The standard text is correct, but stiff. Write a better one in
{language}, as one paragraph of plain text, with one short sentence for each of these points, in this order:
1. The price per night and the nights booked.
2. The income per year, and what is left of it after costs and tax.
{third}

Rules:
- Never join two points in one sentence, and use no semicolon.
- Use only these facts. They are finished: do not calculate, round or add anything.
- The price per night, the nights booked, the income and what is left of it are predictions. Each of them
  needs its range in brackets right behind it, as in the standard text. That makes 4 numbers with 4 ranges.
  The rent of the tenant is not a prediction of the model.
- Spell every number exactly as in the facts, in digits and with its unit. No other numbers, also not in
  words: no "two", "half", "double" or "three months".
- The app has decided which option is ahead. Repeat that result, never another one.
- Write about the flat, never to the owner. No promise, no advice, no opinion, no greeting. Say nothing that
  is not in the facts.
- A minus means a loss. Call it a loss and keep the minus. Always say "after costs and tax", not only one.
{more}"""
MORE = {
    "en": """\
- Write "the model predicts" only in the first sentence, and after it "about" and "would".""",
    "sq": """\
- Write "modeli parashikon" only in the first sentence, and after it "rreth" and "do të ishte". Never
  "do të fitosh" or "do të kesh". Use Albanian words only, with ë and ç: "të ardhura" for the income, and
  "fitim" only for what is left after costs and tax. Take the other financial words from the standard text,
  and check the grammar of every sentence.""",
}
# The last sentences, only as they fit the flat. Asked for more, the AI invents it.
COMPARISON = (
    "A long-term tenant: rent a month, what is left a year, who is ahead by how much a year. One sentence."
)
BREAK_EVEN = "From which share of nights Airbnb comes out ahead."
NEVER = "That Airbnb would not come out ahead even with every night booked."
SEASONS = "What summer and winter bring in."
WARNING = "That few real flats are near, so the figures are less certain."
ABOUT_EQUAL = (
    "A long-term tenant: rent a month, what is left a year, that both are about equal. One sentence."
)
NO_COMPARISON = "That a comparison with a long-term tenant is not possible, as a figure for it is missing."
ZONES = {
    "centre": "in the centre of Tirana",
    "middle": "between the centre and the edge of Tirana",
    "edge": "at the edge of Tirana",
}
RESULT = {
    "airbnb": "Airbnb is ahead by {difference} a year",
    "tenant": "the long-term tenant is ahead by {difference} a year",
    "about_equal": "both options are about equal",
}


def write_rules(request: ExplainRequest) -> str:
    """What the AI is asked to do: the sentences and the rules that fit this flat."""
    numbers = written_numbers(request)
    last = [{None: NO_COMPARISON, "about_equal": ABOUT_EQUAL}.get(request.winner, COMPARISON)]
    if request.uncertain:
        last.append(WARNING)
    elif request.winner and request.break_even_nights is not None:
        last.append(BREAK_EVEN if "break_even_nights" in numbers else NEVER)
    elif {"summer_income", "winter_income"} <= set(numbers):
        last.append(SEASONS)
    return INSTRUCTIONS.format(
        language={"en": "English", "sq": "Albanian"}[request.language],
        third="\n".join(f"{place}. {sentence}" for place, sentence in enumerate(last, start=3)),
        more=MORE[request.language],
    )


def list_facts(request: ExplainRequest) -> str:
    """Everything the AI is told about the flat: one line for each finished number or option."""
    numbers = written_numbers(request)
    home = {0: "a studio", 1: "1 bedroom"}.get(request.bedrooms, f"{request.bedrooms} bedrooms")
    facts = [f"Flat: {home}, {ZONES[request.distance_zone]}"]
    for name, label in {
        "rate": "Predicted price per night",
        "nights": "Predicted share of nights booked",
        "income": "Predicted Airbnb income per year, before costs and tax",
        "airbnb_profit": "Airbnb profit per year, after costs and tax",
    }.items():
        facts.append(
            f"{label}: {numbers[name]} (range {numbers[name + '_low']} to {numbers[name + '_high']})"
        )
    for name, label in {
        "monthly_rent": "Rent from a long-term tenant, per month",
        "rent_profit": "Profit per year with that tenant, after costs and tax",
        "airbnb_payback_years": "Airbnb has paid for the flat after this number of years",
        "rent_payback_years": "The tenant has paid for the flat after this number of years",
        "summer_income": "Airbnb income of June to August together",
        "winter_income": "Airbnb income of December to February together",
    }.items():
        if name in numbers:
            facts.append(f"{label}: {numbers[name]}")
    if request.winner and ("difference" in numbers or request.winner == "about_equal"):
        facts.append(f"Result: {RESULT[request.winner].format(**numbers)}")
    if "break_even_nights" in numbers:
        share = numbers["break_even_nights"]
        facts.append(f"Airbnb comes out ahead only if more than {share} of the nights are booked")
    elif request.break_even_nights is not None:
        facts.append("Airbnb would not come out ahead even with every night booked")
    if request.uncertain:
        facts.append("Few real flats are near, so the predictions are less certain than usual")
    return "\n".join(facts)


class Groq:
    """The AI service. One question, no second try."""

    def __init__(self, model: str, key: str, transport: httpx.AsyncBaseTransport | None = None):
        self.model, self.key, self.transport = model, key, transport

    async def write(self, instructions: str, facts: str) -> str:
        question = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": instructions},
                {"role": "user", "content": facts},
            ],
            "reasoning_effort": "low",
            "include_reasoning": False,
            "temperature": 0.3,
            "max_completion_tokens": MOST_TOKENS,
        }
        async with httpx.AsyncClient(timeout=SECONDS, transport=self.transport) as client:
            answer = await client.post(URL, json=question, headers={"Authorization": f"Bearer {self.key}"})
        answer.raise_for_status()
        choice = answer.json()["choices"][0]
        if choice["finish_reason"] != "stop":
            raise ValueError("the answer is not complete")
        return choice["message"]["content"]


def tidy(text: str, language: str) -> str:
    """One line, with plain hyphens, and every sign kept beside its number. The AI sometimes separates
    thousands with a narrow space. Both languages use a mark."""
    text = re.sub(r"(?<=[0-9])\u202f(?=[0-9]{3})", "," if language == "en" else ".", text)
    text = " ".join(text.replace("\u2011", "-").split())
    text = re.sub(r"(?<=[0-9]) %", "%", text)
    text = re.sub(r"€[-−](?=[0-9])", "-€", text)
    text = re.sub(r"(?<=[0-9]) €", "\u00a0€", text)
    return text[:1].upper() + text[1:]


class Explainer:
    """Asks the AI, checks its text and keeps it in memory. Without a client there is only our own text."""

    def __init__(self, client: Groq | None):
        self.client = client
        self.texts: dict[str, str] = {}  # only checked texts of the AI, so a failure is tried again next time

    async def ask(self, request: ExplainRequest) -> str:
        """The text of the AI, or an error that says why there is none."""
        if self.client is None:
            raise ValueError("no key")
        facts = f"Facts:\n{list_facts(request)}\n\nStandard text:\n{fill_template(request)}"
        async with asyncio.timeout(SECONDS):
            text = await self.client.write(write_rules(request), facts)
        text = tidy(text, request.language)
        if problem := find_problem(text, request):
            raise ValueError(problem)
        return text

    async def explain(self, request: ExplainRequest) -> tuple[str, Literal["llm", "template"]]:
        start, key, source = time.perf_counter(), request.model_dump_json(), "llm"
        try:
            if key not in self.texts:
                self.texts[key] = await self.ask(request)
            text = self.texts[key]
        except Exception:  # whatever went wrong, the owner gets a correct text
            text, source = fill_template(request), "template"
        now, seconds = time.strftime("%H:%M:%S"), time.perf_counter() - start
        log.info("summary at %s after %.1f s: %s, %s", now, seconds, request.language, source)
        return text, source


def read_settings(path: Path = ROOT / ".env") -> dict[str, str]:
    """The settings in .env. One that is set in the terminal goes first."""
    lines = path.read_text(encoding="utf-8").splitlines() if path.exists() else []
    pairs = [line.split("=", 1) for line in lines if "=" in line and not line.lstrip().startswith("#")]
    return {name.strip(): value.strip().strip("\"'") for name, value in pairs} | dict(os.environ)


def load_explainer(path: Path = ROOT / ".env") -> Explainer:
    """With the model and the key from .env. If one is missing, every summary is our own text."""
    settings = read_settings(path)
    model, key = settings.get("LLM_MODEL"), settings.get("LLM_API_KEY")
    return Explainer(Groq(model, key) if model and key else None)

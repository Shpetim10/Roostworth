"""The summary in words. A fake client plays the AI, so nothing here uses the network."""

import asyncio
import json
import logging
import random
import re
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

from api import explain, summary_check
from api.explain import Explainer, Groq, fill_template, find_problem, list_facts, read_template
from api.main import app, get_explainer, get_predictor
from api.schemas import ExplainAnswer, ExplainRequest

# The flat of the plan, with the worked examples of web/lib/finance.cases.json.
NUMBERS = {
    "bedrooms": 2,
    "distance_zone": "centre",
    "uncertain": False,
    "rate": {"low": 47, "likely": 55, "high": 63},
    "nights": {"low": 0.44, "likely": 0.52, "high": 0.6},
    "income": {"low": 8300, "likely": 10439, "high": 12700},
    "summer_income": 3724,
    "winter_income": 1720,
    "airbnb_profit": {"low": 3855, "likely": 5673.15, "high": 7595},
    "monthly_rent": 830,
    "rent_profit": 7742.7,
    "profit_difference": -2069.55,
    "winner": "tenant",
    "break_even_nights": 0.6413,
    "airbnb_payback_years": 31.73,
    "rent_payback_years": 23.25,
}
NO_RENT = dict.fromkeys(
    ["monthly_rent", "rent_profit", "profit_difference", "winner", "break_even_nights", "rent_payback_years"]
)
LOSS = {"airbnb_profit": {"low": -3000, "likely": -500, "high": 800}, "airbnb_payback_years": None}
AIRBNB = {"winner": "airbnb", "monthly_rent": 500, "rent_profit": 4545, "profit_difference": 1128.15}
EQUAL = {"winner": "about_equal", "monthly_rent": 620, "rent_profit": 5707.8, "profit_difference": -34.65}
SAVED = json.loads(Path("docs/summary-check.json").read_text(encoding="utf-8"))

GOOD = {
    "en": "The model predicts about €55 a night (€47 to €63). With a tenant, about €7,743 a year is left. "
    "So the tenant is ahead by about €2,070 a year.",
    "sq": "Modeli parashikon rreth 55 € për natë (47 € deri në 63 €). Me qiramarrës do të mbeteshin rreth "
    "7.743 € në vit. Pra qiramarrësi del rreth 2.070 € në vit përpara.",
}


def request_for(language="en", **changes):
    return ExplainRequest(**{**NUMBERS, **changes}, language=language)


def problem(sentence, language="en", **changes):
    """What the check says about a good text with one more sentence."""
    return find_problem(f"{GOOD[language]} {sentence}", request_for(language, **changes))


class FakeAI:
    """Answers each question with the next text. An error is raised, a number is waited."""

    def __init__(self, *answers):
        self.answers, self.questions = list(answers), []

    async def write(self, instructions, facts):
        self.questions.append((instructions, facts))
        answer = self.answers.pop(0)
        if isinstance(answer, Exception):
            raise answer
        if isinstance(answer, int):
            await asyncio.sleep(answer)
        return answer


def ask(explainer, request):
    return asyncio.run(explainer.explain(request))


# The numbers


def test_numbers_are_spelled_as_on_the_screen():
    """The same cases as web/lib/format.ts."""
    changes = {**LOSS, "rate": {"low": 46.5, "likely": 5700, "high": 1234567}, "airbnb_payback_years": 5.45}
    english = explain.written_numbers(request_for("en", **changes))
    albanian = explain.written_numbers(request_for("sq", **changes))
    assert (english["rate"], albanian["rate"]) == ("€5,700", "5.700\u00a0€")
    assert (english["rate_low"], english["rate_high"]) == ("€47", "€1,234,567")
    assert (english["airbnb_profit"], albanian["airbnb_profit"]) == ("-€500", "-500\u00a0€")
    assert (english["nights"], albanian["nights"]) == ("52%", "52%")
    assert (english["airbnb_payback_years"], albanian["airbnb_payback_years"]) == ("5.5", "5,5")
    assert english["difference"] == "€2,070"  # who is ahead is said in words


@pytest.mark.parametrize("language", ["en", "sq"])
def test_a_good_text_passes(language):
    assert find_problem(GOOD[language], request_for(language)) is None


@pytest.mark.parametrize(
    ("sentence", "fine"),
    [
        ("Income is €10,439 (€8,300 to €12,700).", True),
        ("Income is €10,400 (€8,300 to €12,700).", True),
        ("Income is €10,440 (€8,300 to €12,700).", True),
        ("Income is €10,000 (€8,300 to €12,700).", False),  # too rough
        ("Income is €10,500 (€8,300 to €12,700).", False),
        ("The summer brings €3,724.", True),
        ("The summer brings €3,700.", True),
        ("The summer brings €3.724.", False),  # Albanian spelling
        ("The summer brings 3 724 euros.", False),
        ("The summer brings €3,7240.", False),
        ("The summer brings 3.7k euros.", False),
        ("The flat is paid after 31.7 years.", True),
        ("The flat is paid after 32 years.", True),
        ("The flat is paid after 30 years.", False),
        ("The flat is paid after 31,7 years.", False),
        ("It has 2 bedrooms.", True),
        ("It has 3 bedrooms.", False),
        ("It is a 2-bedroom flat.", True),
        ("It is empty for 12 weeks.", False),
        ("Airbnb needs more than 64% of the nights.", True),
        ("Airbnb needs more than 64.1 percent of the nights.", True),
        ("Airbnb needs more than €64.", False),  # a share is not an amount
        ("The summer brings 3,724%.", False),
        ("The summer brings -€3,724.", False),  # not a loss
        ("The winter brings ¾ of it.", False),
    ],
)
def test_numbers_in_english(sentence, fine):
    assert (problem(sentence) is None) == fine


@pytest.mark.parametrize(
    ("sentence", "fine"),
    [
        ("Vera sjell 3.724 €.", True),
        ("Vera sjell 3.700 euro.", True),
        ("Vera sjell 3,724 €.", False),  # English spelling
        ("Banesa shlyhet pas 31,7 vjetësh.", True),
        ("Banesa shlyhet pas 31.7 vjetësh.", False),
        ("Airbnb ka nevojë për 64% të netëve.", True),
        ("Airbnb ka nevojë për 64 për qind të netëve.", True),
        ("Ka 2 dhoma gjumi.", True),
        ("Ka 3 dhoma gjumi.", False),
    ],
)
def test_numbers_in_albanian(sentence, fine):
    assert (problem(sentence, "sq") is None) == fine


def test_a_half_year_can_be_5_point_5_or_5_comma_5():
    changes = {"airbnb_payback_years": 5.5}
    assert problem("It takes 5.5 years.", **changes) is None
    assert problem("It takes 5,5 years.", **changes) == "an unknown number"
    assert problem("Zgjat 5,5 vjet.", "sq", **changes) is None
    assert problem("Zgjat 5.5 vjet.", "sq", **changes) == "an unknown number"


def test_a_number_that_was_not_sent_is_unknown():
    assert problem("The winter brings €1,720.") is None
    assert problem("The winter brings €1,720.", winter_income=None) == "an unknown number"
    # From 100% on it only means "never", so the number itself is not shown.
    assert problem("Airbnb needs 123%.", break_even_nights=1.23) == "an unknown number"


# The words


@pytest.mark.parametrize(
    ("language", "sentence", "why"),
    [
        ("en", "The summer brings twice as much.", "a number in words"),
        ("en", "That is five months.", "a number in words"),
        ("sq", "Vera sjell dyfishin.", "a number in words"),
        ("sq", "Kjo është gjysma.", "a number in words"),
        ("en", "You will earn more.", "a promise or advice"),
        ("en", "This is guaranteed.", "a promise or advice"),
        ("en", "An owner should choose the tenant.", "a promise or advice"),
        ("sq", "Kështu do të fitosh më shumë.", "a promise or advice"),
        ("sq", "Kjo është e garantuar.", "a promise or advice"),
        ("sq", "Kjo është about njësoj.", "words of the other language"),
        ("en", "Kjo është e mirë për ne.", "words of the other language"),
        ("en", "We know few flats nearby.", "the warning about few flats is missing or made up"),
        ("sq", "Ka pak apartamente pranë.", "the warning about few flats is missing or made up"),
        ("en", "It is **good**.", "not plain text"),
        ("en", "One more. And more.", "not three or four sentences"),
        ("en", "Income is €10,439.", "a prediction without its range"),
    ],
)
def test_words_that_are_refused(language, sentence, why):
    assert problem(sentence, language) == why


def test_the_warning_may_not_get_lost():
    lost = "the warning about few flats is missing or made up"
    assert find_problem(GOOD["en"], request_for(uncertain=True)) == lost
    assert problem("We know few real flats nearby.", uncertain=True) is None
    assert find_problem("", request_for()) == "not three or four sentences"


def test_the_winner_is_the_one_of_the_app():
    start = "The model predicts a price. It also predicts the nights."
    after = "With a tenant at €830 a month, Airbnb is ahead by €2,070 a year."
    assert find_problem(f"{start} {after}", request_for()) == "another winner than the app"
    assert find_problem(f"{start} The tenant is ahead.", request_for()) == "the result is missing"
    right = "With a tenant at €500 a month, Airbnb is ahead by €1,128 a year."
    assert find_problem(f"{start} {right}", request_for(**AIRBNB)) is None
    assert find_problem(f"{start} The tenant loses.", request_for(**EQUAL)) == "the result is missing"
    assert find_problem(f"{start} Both are about equal.", request_for(**EQUAL)) is None
    alone = request_for(**NO_RENT)
    assert find_problem(f"{start} Airbnb is the better one.", alone) == "a winner without a comparison"
    assert find_problem(f"{start} The summer brings €3,724.", alone) is None


def test_a_loss_is_called_a_loss():
    result = "The tenant is ahead by €2,070 a year."
    profit = "The model predicts a profit of €500 (€3,000 to €800)."
    loss = "The model predicts a loss of -€500 (-€3,000 to €800)."
    end = "Costs are high."
    request = request_for(**LOSS)
    assert find_problem(f"{profit} {result} {end}", request) == "a loss that is not called one"
    assert find_problem(f"{loss} {result} {end}", request) is None


# Our own text


def test_both_templates_say_the_same_things():
    english, albanian = read_template("en"), read_template("sq")
    assert list(english) == list(albanian)
    for name, sentence in english.items():
        assert set(re.findall(r"{\w+}", sentence)) == set(re.findall(r"{\w+}", albanian[name])), name


def test_the_albanian_template_is_marked_as_a_draft():
    first = (explain.TEMPLATES / "sq.txt").read_text(encoding="utf-8").splitlines()[0]
    assert "DRAFT" in first


def made_up_numbers(seed):
    """Any request the contract allows, with a winner that fits the numbers."""
    dice = random.Random(seed)

    def ends(low, high):
        return dict(
            zip(("low", "likely", "high"), sorted(dice.uniform(low, high) for _ in range(3)), strict=True)
        )

    profit, tenant = ends(-9000, 40000), dice.uniform(-300, 20000)
    difference = profit["likely"] - tenant
    winner = "about_equal" if abs(difference) <= 100 else "airbnb" if difference > 0 else "tenant"
    rent = {"monthly_rent": dice.uniform(50, 2000), "rent_profit": tenant, "profit_difference": difference}
    return {
        **NUMBERS,
        "bedrooms": dice.randint(0, 6),
        "distance_zone": dice.choice(["centre", "middle", "edge"]),
        "uncertain": dice.random() < 0.3,
        "rate": ends(10, 400),
        "nights": ends(0, 1),
        "income": ends(0, 90000),
        "airbnb_profit": profit,
        "summer_income": dice.choice([None, dice.uniform(0, 9000)]),
        **(NO_RENT if dice.random() < 0.3 else {**rent, "winner": winner}),
        "break_even_nights": dice.choice([None, dice.uniform(0, 1.5)]),
    }


@pytest.mark.parametrize("language", ["en", "sq"])
def test_the_standard_text_always_passes_the_check(language):
    for numbers in [NUMBERS, *SAVED, *map(made_up_numbers, range(300))]:
        request = ExplainRequest(**numbers, language=language)
        text = fill_template(request)
        assert find_problem(text, request) is None, text


def test_the_standard_text_fits_the_flat():
    text = fill_template(request_for())
    assert "a 2-bedroom flat in the centre of Tirana" in text
    assert "the tenant comes out about €2,070 a year ahead" in text
    assert "more than about 64%" in text
    assert "a studio" in fill_template(request_for(bedrooms=0))
    assert "a 1-bedroom flat" in fill_template(request_for(bedrooms=1))
    assert "a loss: about -€500 (-€3,000 to €800)" in fill_template(request_for(**LOSS))
    assert "Airbnb comes out about €1,128 a year ahead" in fill_template(request_for(**AIRBNB))
    assert "about the same" in fill_template(request_for(**EQUAL))
    assert "even with every night booked" in fill_template(request_for(break_even_nights=1.2))
    assert "few real flats" in fill_template(request_for(uncertain=True))
    alone = fill_template(request_for(**NO_RENT))
    assert "no comparison" in alone
    assert "about €3,724" in alone
    assert len(re.findall(r"\.(?=\s|$)", fill_template(request_for(**NO_RENT, summer_income=None)))) == 3


# Asking the AI


def test_a_checked_text_is_shown_and_asked_for_only_once():
    ai = FakeAI(GOOD["en"], GOOD["sq"])
    explainer = Explainer(ai)
    assert ask(explainer, request_for("en")) == (GOOD["en"], "llm")
    assert ask(explainer, request_for("en")) == (GOOD["en"], "llm")
    assert len(ai.questions) == 1
    text, source = ask(explainer, request_for("sq"))
    assert (text.replace("\u00a0", " "), source) == (GOOD["sq"], "llm")
    assert len(ai.questions) == 2


@pytest.mark.parametrize(
    "answer",
    [
        GOOD["en"].replace("7,743", "7,744"),  # one wrong number
        "",
        None,
        httpx.ConnectError("no wifi"),
        KeyError("choices"),
        2,  # seconds, longer than the limit of this test
    ],
)
def test_without_a_usable_answer_the_owner_gets_the_standard_text(monkeypatch, answer):
    monkeypatch.setattr(explain, "SECONDS", 0.05)
    explainer, request = Explainer(FakeAI(answer, GOOD["en"])), request_for()
    assert ask(explainer, request) == (fill_template(request), "template")
    # A failure is not kept: the next time the AI is asked again.
    assert ask(explainer, request) == (GOOD["en"], "llm")


def test_without_a_key_there_is_only_the_standard_text():
    request = request_for("sq")
    assert ask(Explainer(None), request) == (fill_template(request), "template")


def test_the_limit_is_six_seconds():
    assert explain.SECONDS == 6


def test_the_ai_gets_only_finished_numbers():
    ai = FakeAI(GOOD["en"])
    ask(Explainer(ai), request_for())
    instructions, facts = ai.questions[0]
    assert "English" in instructions
    assert "{" not in instructions + facts
    known = explain.numbers_of(request_for())
    shown = list(explain.numbers_in(facts, "en"))
    assert len(shown) > 20
    assert all(any(explain.could_be(number, one) for one in known) for number in shown)


def test_the_question_fits_the_flat():
    def question(language="en", **changes):
        ai = FakeAI("")
        ask(Explainer(ai), request_for(language, **changes))
        return ai.questions[0][0]

    # Asked for something the flat does not have, the AI would invent it.
    asked = {
        "every": question(),
        "uncertain": question(uncertain=True),
        "no rent": question(**NO_RENT),
        "never": question(break_even_nights=1.3),
        "equal": question(**EQUAL),
    }
    assert [name for name, text in asked.items() if "few real flats" in text] == ["uncertain"]
    assert [name for name, text in asked.items() if "is not possible" in text] == ["no rent"]
    assert [name for name, text in asked.items() if "From which share" in text] == ["every", "equal"]
    assert [name for name, text in asked.items() if "both are about equal" in text] == ["equal"]
    assert [name for name, text in asked.items() if "summer and winter" in text] == ["no rent"]
    assert [name for name, text in asked.items() if "even with every night" in text] == ["never"]
    assert "modeli parashikon" in question("sq")
    assert "even with every night booked" in list_facts(request_for(break_even_nights=1.3))


def test_only_time_language_and_source_are_logged(caplog):
    caplog.set_level(logging.DEBUG)
    explainer = Explainer(FakeAI(GOOD["en"], ValueError("secret reason")))
    ask(explainer, request_for("en"))
    ask(explainer, request_for("sq"))
    lines = [record.getMessage() for record in caplog.records if record.name == explain.log.name]
    assert len(lines) == 2
    pattern = r"summary at \d\d:\d\d:\d\d after \d+\.\d s: (en, llm|sq, template)"
    assert all(re.fullmatch(pattern, line) for line in lines)
    assert "secret" not in caplog.text


def groq(reply):
    """The real client with a made-up answer of the service, and what it was sent."""
    sent = []

    def answer(request):
        sent.append(request)
        return reply

    return Groq("some-model", "gsk-test", httpx.MockTransport(answer)), sent


def reply(text, reason="stop"):
    return httpx.Response(200, json={"choices": [{"finish_reason": reason, "message": {"content": text}}]})


def test_the_request_to_groq():
    client, sent = groq(reply("Fine."))
    assert asyncio.run(client.write("Be short.", "Flat: a studio")) == "Fine."
    assert str(sent[0].url) == "https://api.groq.com/openai/v1/chat/completions"
    assert sent[0].headers["authorization"] == "Bearer gsk-test"
    body = json.loads(sent[0].content)
    assert body["model"] == "some-model"
    assert [message["content"] for message in body["messages"]] == ["Be short.", "Flat: a studio"]
    assert "gsk-test" not in sent[0].content.decode()


@pytest.mark.parametrize(
    "answer",
    [
        httpx.Response(429, json={"error": {"message": "too many"}}),
        httpx.Response(401, json={"error": {"message": "wrong key"}}),
        httpx.Response(200, text="not json"),
        httpx.Response(200, json={}),
        reply(GOOD["en"], reason="length"),  # cut off
    ],
)
def test_a_refusal_by_groq_leads_to_the_standard_text(answer):
    client, sent = groq(answer)
    assert ask(Explainer(client), request_for())[1] == "template"
    assert len(sent) == 1  # no second try


def test_spaces_and_hyphens_of_the_ai_are_tidied():
    assert (
        explain.tidy("A 2\u2011bedroom flat,\n about €2\u202f981.", "en") == "A 2-bedroom flat, about €2,981."
    )
    assert explain.tidy("It loses €-676.", "en") == "It loses -€676."
    assert explain.tidy("rreth 2\u202f981\u202f€ dhe 30\u202f%", "sq") == "Rreth 2.981\u00a0€ dhe 30%"


# The settings


def test_settings_come_from_the_file_unless_the_terminal_has_them(tmp_path, monkeypatch):
    for name in ("LLM_MODEL", "LLM_API_KEY"):
        monkeypatch.delenv(name, raising=False)
    file = tmp_path / ".env"
    assert explain.load_explainer(file).client is None
    file.write_text('# Key\nLLM_MODEL=one/model\nLLM_API_KEY="abc=1"\n', encoding="utf-8")
    client = explain.load_explainer(file).client
    assert (client.model, client.key) == ("one/model", "abc=1")
    monkeypatch.setenv("LLM_MODEL", "other/model")
    assert explain.load_explainer(file).client.model == "other/model"
    file.write_text("LLM_MODEL=one/model\nLLM_API_KEY=\n", encoding="utf-8")
    assert explain.load_explainer(file).client is None


# The endpoint and the page to read


@pytest.fixture
def client():
    explainer = Explainer(FakeAI(GOOD["en"], "Nonsense."))
    app.dependency_overrides[get_explainer] = lambda: explainer
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_the_endpoint_says_who_wrote_the_text(client):
    first = client.post("/explain", json={**NUMBERS, "language": "en"})
    assert first.status_code == 200
    answer = ExplainAnswer.model_validate(first.json())
    assert (answer.text, answer.source, answer.example) == (GOOD["en"], "llm", False)
    assert (answer.model_version, answer.data_date) == (get_predictor().version, get_predictor().data_date)
    second = client.post("/explain", json={**NUMBERS, "language": "sq"}).json()
    assert second["source"] == "template"
    assert second["text"] == fill_template(request_for("sq"))


@pytest.mark.parametrize("private", ["pin", "address", "name", "text", "purchase_price"])
def test_the_endpoint_refuses_private_fields(client, private):
    response = client.post("/explain", json={**NUMBERS, "language": "en", private: "Rruga e Durrësit 5"})
    assert response.status_code == 422
    assert response.json()["field"] == private
    assert "Durrësit" not in response.text


def test_the_page_shows_the_input_and_says_what_was_refused():
    explainer = Explainer(FakeAI(GOOD["en"], GOOD["sq"].replace("7.743", "9.999")))
    summaries = asyncio.run(summary_check.summarise(explainer, [NUMBERS], pause=0))
    page = summary_check.write_page(summaries, "some-model")
    assert "**1 of 2** are by the AI (`some-model`)" in page
    assert "## 1. 2 bedrooms, in the centre of Tirana" in page
    assert "- Predicted price per night: €55 (range €47 to €63)" in page
    assert f"**English, by the AI**\n\n{GOOD['en']}" in page
    assert (
        f"**Albanian, standard text, because: an unknown number**\n\n{fill_template(request_for('sq'))}"
        in page
    )
    assert "9.999" not in page

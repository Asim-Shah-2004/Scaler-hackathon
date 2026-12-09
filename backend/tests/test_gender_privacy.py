from types import SimpleNamespace

from app.agent import actions as act
from app.agent.turn import Turn


def stub(**user):
    return SimpleNamespace(user=user)


def test_private_word_replaces_period_words():
    turn = stub(gender="female", period_alias="chumki")
    said = Turn._private_words(turn, "Your period started today. Menstruation lasts 5 days. पीरियड आया?")
    assert "period" not in said.lower() and "menstruation" not in said.lower() and "पीरियड" not in said
    assert said.count("chumki") == 3


def test_no_alias_keeps_text():
    assert Turn._private_words(stub(gender="female"), "Your period") == "Your period"


def test_men_cannot_open_womens_features():
    man = stub(gender="male")
    assert Turn._womens_only(man, act.Navigate(type="navigate", screen="cycle"))
    assert Turn._womens_only(man, act.Navigate(type="navigate", screen="benefits"))
    assert Turn._womens_only(man, act.LogPeriod(type="log_period", start_date="2026-12-01"))
    assert not Turn._womens_only(man, act.Navigate(type="navigate", screen="visits"))
    concern = act.LogConcern(type="log_concern", summary="chest pain", specialty="gynaecology")
    assert not Turn._womens_only(man, concern) and concern.specialty == "general"
    assert not Turn._womens_only(stub(gender="female"), act.Navigate(type="navigate", screen="cycle"))

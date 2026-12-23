"""Policy rates: BIS history extended by direct sources and recorded decisions."""
import datetime as dt

from pipeline import calc
from pipeline import run as runmod
from pipeline.store import Previous


def _run(tmp_path, today, bis_obs, fred_dfr=None):
    r = runmod.Run(tmp_path, Previous(None), "full", None)
    r.today = dt.date.fromisoformat(today)
    r.cfg = {"policy_rates": {"stale_days": 21, "areas": {
        "XM": {"name": "ECB", "bank": "ECB", "direct": "fred_ecb_dfr"}, "JP": {"name": "BoJ", "bank": "BoJ"}}}}
    r.obs["ECBDFR"] = fred_dfr or []
    content = {"policy_decisions.yaml": {"decisions": [
        {"area": "JP", "announced": "2026-12-18", "effective": "2026-12-21", "rate": 1.5, "source": "boj"},
        {"area": "XM", "announced": "2026-12-17", "effective": "2026-12-23", "rate": 2.75, "source": "ecb"}]},
        "calendar.yaml": {"banks": {"ECB": {"meetings": [{"date": "2026-12-17"}]}, "BoJ": {"meetings": [{"date": "2026-12-18"}]}}}}
    saved = runmod.bis.fetch, runmod.load_content
    runmod.bis.fetch, runmod.load_content = (lambda areas, start: bis_obs), (lambda n: content[n])
    try:
        r.run_policy_rates()
    finally:
        runmod.bis.fetch, runmod.load_content = saved
    return r


BIS = {"XM": [("2026-09-16", 2.5), ("2026-12-15", 2.5)], "JP": [("2026-09-24", 1.25), ("2026-12-15", 1.25)]}


def test_recorded_decisions_fill_the_bis_lag(tmp_path):
    r = _run(tmp_path, "2026-12-23", BIS, [("2026-12-15", 2.5), ("2026-12-22", 2.5)])
    assert r.obs["POL_JP"] == [("2026-09-24", 1.25), ("2026-12-21", 1.5)]
    assert r.obs["POL_XM"] == [("2026-09-16", 2.5), ("2026-12-23", 2.75)]
    assert "boj" in r.meta["POL_JP"]["note"] and not r.meta["POL_JP"]["decision_pending"]


def test_decision_not_applied_before_it_takes_effect(tmp_path):
    r = _run(tmp_path, "2026-12-20", BIS, [("2026-12-18", 2.5)])
    assert r.obs["POL_JP"][-1] == ("2026-12-15", 1.25) and r.meta["POL_JP"]["decision_pending"]
    assert r.obs["POL_XM"][-1] == ("2026-12-18", 2.5) and not r.meta["POL_XM"]["decision_pending"]


def test_provider_wins_once_it_covers_the_date(tmp_path):
    r = _run(tmp_path, "2027-02-01", dict(BIS, JP=[("2026-09-24", 1.25), ("2026-12-21", 1.5), ("2027-01-25", 1.75)]))
    assert r.obs["POL_JP"][-1] == ("2027-01-25", 1.75)


def test_bis_down_and_no_previous_build(tmp_path):
    r = _run(tmp_path, "2026-12-23", {}, [("2026-09-16", 2.5), ("2026-12-22", 2.5)])
    assert r.obs["POL_XM"] == [("2026-09-16", 2.5), ("2026-12-23", 2.75)] and r.meta["POL_XM"]["status"] == "ok"
    assert r.obs["POL_JP"] == [("2026-12-21", 1.5)] and r.meta["POL_JP"]["status"] == "fallback"


def test_decision_pending():
    today = dt.date(2026, 12, 23)
    assert calc.decision_pending("2026-12-15", ["2026-12-18"], today)
    assert not calc.decision_pending("2026-12-18", ["2026-12-18", "2027-01-22"], today)


def test_cross_posted_article_listed_once(tmp_path):
    r = runmod.Run(tmp_path, Previous(None), "full", None)
    saved = runmod.rss.fetch
    runmod.rss.fetch = lambda *a, **k: [{"title": "The World Re-tightens", "date": "2026-12-10", "categories": [],
                                         "link": "https://ishritt.medium.com/the-world-re-tightens-2d59862e444a?source=rss"}]
    try:
        arts = r.build_research()["articles"]
    finally:
        runmod.rss.fetch = saved
    hits = [a for a in arts if a["title"] == "The World Re-tightens"]
    assert len(hits) == 1 and hits[0]["platform"] == "LinkedIn" and hits[0]["category"] == "Monetary policy"

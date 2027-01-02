#!/usr/bin/env python3
"""Counts on how many days a year each kind of weather is there, for every place in places-and-views.json.

  python3 count-every-weather-of-many-places.py [--years 2020-2024] [--only id,id] [--jobs 3]

It reads the hourly reports of NOAA (public data, no key) without keeping them, and writes days-of-every-weather.json
beside this file: for each place the days a year and by month of each kind, the mean warmth of the warmest and the
coldest month, and how many days had reports. --only counts some places again and keeps the others.
What counts as which kind is in `kinds_of` below. A kind counts for a day when one report has it, but clear, mixed and
cloudy are about most hours of the daylight, and a clear night needs two dark hours without clouds. A kind that no station reports (such as a sea of clouds) is not here.
"""
import argparse, collections, csv, datetime as D, importlib.util, io, json, math, multiprocessing, re, urllib.error, urllib.request
from pathlib import Path

HERE = Path(__file__).parent
spec = importlib.util.spec_from_file_location("one", HERE / "count-the-weather-of-a-real-place.py")
one = importlib.util.module_from_spec(spec)
spec.loader.exec_module(one)
TOKEN = re.compile(r"^(\+|-)?((?:MI|BC|PR|DR|BL|SH|TS|FZ)*)((?:DZ|RA|SN|SG|IC|PL|GR|GS|UP|FG|BR|FU|DU|SA|HZ|PO|SQ|FC|SS|DS|VA)*)$")


def number(text, missing):
    value = text.split(",")[0]
    return None if value.lstrip("+-") == missing or not value else int(value) / 10


def words_of(row):
    """The weather in one report as METAR words. Stations that write only numbers (WMO table 4677) are put into the same words."""
    said = re.search(r"(?:METAR|SPECI)\s+(?:COR\s+)?[A-Z]{4}\s+\d{6}Z\s+(.*)", row["REM"])
    if said:
        found = re.split(r"\b(?:TEMPO|BECMG|NOSIG|RMK)\b", said[1])[0].split()
        return {w for w in found if (m := TOKEN.match(w)) and (m[2] or m[3])}
    out = set()
    for key in ("MW1", "MW2", "MW3"):
        c = int((row.get(key) or "0")[:2] or 0)
        for codes, word in (((4,), "FU"), ((5,), "HZ"), ((6,), "DU"), ((7,), "BLDU"), ((8,), "PO"), ((9,), "BLDU"), (range(30, 36), "DS"), ((17, 29), "TS"), ((18,), "SQ"), ((19,), "FC"), ((36, 37), "DRSN"), ((38, 39), "BLSN"),
                            (range(40, 48), "FG"), ((48, 49), "FZFG"), ((50, 51, 52, 53, 54, 55, 58, 59), "DZ"), ((56, 57, 66, 67, 24), "FZRA"), ((60, 61, 62, 63, 80, 81), "RA"), ((64, 65, 82), "+RA"), ((68, 69, 83, 84, 23), "RASN"),
                            ((70, 71, 72, 73, 77, 85), "SN"), ((74, 75, 86), "+SN"), ((76,), "IC"), ((79,), "PL"), ((87, 88), "SG"), ((89, 90), "SHGR"), ((91, 92, 95, 97), "TSRA"), ((93, 94, 96, 99), "TSGR"), ((98,), "DS")):
            if c in codes:
                out.add(word)
    return out


def kinds_of(row, sun):
    """Every kind of weather that this one report shows."""
    words, plain = words_of(row), one.read(row)
    warm, dew, knots, vis, closed = number(row["TMP"], "9999"), number(row["DEW"], "9999"), plain["knots"], plain["vis"], plain["closed"]
    has = lambda *parts: any(part in word for word in words for part in parts)
    spread = None if warm is None or dew is None else warm - dew
    # Some automatic stations use another table, in which the numbers of a dust storm mean fog. Dust needs dry air, and snow a cold day.
    if spread is not None and spread < 5 and "DS" in words:
        words = words - {"DS"} | {"FG"}
    if warm is not None and warm > 6:
        words = {w for w in words if not re.search("SN|SG|PL|IC|FZ", w) }
    wet, out = has("RA", "DZ", "SN", "GR", "GS", "PL"), set()
    add = lambda name, true: out.add(name) if true else None
    add("storm", has("TS")); add("dryStorm", has("TS") and not wet); add("hail", has("GR", "GS")); add("snow", has("SN", "SG"))
    add("heavySnow", any(w.startswith("+") and "SN" in w for w in words)); add("driftingSnow", has("BLSN", "DRSN")); add("blizzard", has("SN") and knots >= 30 and vis <= 800)
    add("rain", has("RA")); add("drizzle", has("DZ")); add("downpour", any(w.startswith("+") and "RA" in w for w in words)); add("sunShower", has("RA") and not closed and sun > 5)
    add("sleet", has("RASN", "SNRA")); add("freezingRain", has("FZRA", "FZDZ")); add("icePellets", has("PL")); add("diamondDust", has("IC"))
    add("fog", has("FG") and vis < 1000); add("rimeFog", has("FZFG"))
    add("sandstorm", has("SS", "DS") or has("BLDU", "BLSA") and vis <= 1000); add("dust", has("DU", "SA", "DS", "SS")); add("dustDevil", has("PO")); add("haze", has("HZ", "FU")); add("funnel", has("FC"))
    add("wind", knots >= 17); add("gale", 34 <= knots < 120); add("hurricane", 64 <= knots < 200)
    if warm is not None:
        add("heat", warm >= 35); add("shimmer", warm >= 32 and (spread or 0) >= 12 and sun > 35 and not closed and not wet and knots < 15); add("deepCold", warm <= -25)
        add("frost", dew is not None and -15 <= warm <= 0 and warm - dew <= 2 and not closed and not wet and sun < 5 and knots < 8)
    # A station that never speaks of the sky must not look like one without clouds.
    add("skySeen", re.search(r"\b(?:CAVOK|SKC|CLR|NSC|NCD|(?:FEW|SCT|BKN|OVC|VV)\d{3})", row["REM"]) or (row.get("GF1") or "99")[:2] not in ("99", ""))
    add("cloud", closed and not wet); add("open", not closed and not wet); add("clearNight", not closed and not wet and sun < -12 and vis >= 8000)
    return out


def count(job):
    place, first, last = job
    offset, lat, lon = D.timedelta(hours=place["offset"]), place["lat"], place["lon"]
    days, per_month, warmth, rain_hours, strong = collections.defaultdict(set), collections.defaultdict(set), collections.defaultdict(list), set(), set()
    light_hours, star_hours = collections.defaultdict(set), collections.defaultdict(set)
    closed_hours = collections.defaultdict(set)
    reports = skies = 0
    for year in range(first, last + 1):
        try:
            with urllib.request.urlopen(f"{one.BASE}/{year}/{place['station']}.csv", timeout=60) as answer:
                text = io.TextIOWrapper(answer, encoding="utf-8", errors="replace").read()
        except urllib.error.HTTPError:
            continue
        for row in csv.DictReader(io.StringIO(text)):
            utc = D.datetime.fromisoformat(row["DATE"])
            local = utc + offset
            day, sun = local.date(), one.sun_height(utc, lat, lon)
            per_month[local.month].add(day)
            warm = number(row["TMP"], "9999")
            if warm is not None:
                warmth[local.month].append(warm)
            kinds = kinds_of(row, sun)
            reports += 1
            skies += "skySeen" in kinds
            if sun > 0:
                light_hours[day].add(local.hour)
                if "open" not in kinds:
                    closed_hours[day].add(local.hour)
            if kinds & {"rain", "storm"}:
                rain_hours.add(utc.replace(minute=0))
            if 0 < sun < 42 and "open" in kinds | ({"open"} if "sunShower" in kinds else set()) and {utc.replace(minute=0), utc.replace(minute=0) - one.HOUR} & rain_hours:
                days["rainbow"].add(day)
            if "clearNight" in kinds:
                star_hours[day].add(local.hour)
            for kind in kinds - {"open", "cloud", "clearNight", "skySeen"}:
                if kind == "hurricane" and day not in strong:
                    strong.add(day)  # One report alone is more often a slip than a storm.
                    continue
                days[kind].add(day)
    for day, light in light_hours.items():
        if len(light) >= 3:
            days["clear" if len(closed_hours[day]) * 3 <= len(light) else "cloud" if len(closed_hours[day]) * 3 >= len(light) * 2 else "mixed"].add(day)
    days["clearNight"] = {day for day, dark in star_hours.items() if len(dark) >= 2}
    if skies * 3 < reports:
        for kind in ("clear", "mixed", "cloud", "clearNight", "rainbow", "sunShower", "shimmer", "frost"):
            days.pop(kind, None)
    seen = sum(map(len, per_month.values()))
    if not seen:
        return place["id"], None
    # The share of the days with reports, so that a month without a station does not count as calm.
    months = {kind: [round(30.44 * sum(d.month == m for d in found) / max(1, len(per_month[m])), 2) for m in range(1, 13)] for kind, found in days.items()}
    noon = lambda n: 90 - abs(lat - 23.44 * -math.cos(2 * math.pi * (n + 10) / 365))
    low = lambda n: -90 + abs(lat + 23.44 * -math.cos(2 * math.pi * (n + 10) / 365))
    means = [sum(v) / len(v) for v in warmth.values()]
    return place["id"], {"days": {kind: round(sum(by), 1) for kind, by in sorted(months.items())}, "months": dict(sorted(months.items())),
                         "midnightSun": sum(low(n) > -0.83 for n in range(365)), "polarNight": sum(noon(n) < -0.83 for n in range(365)),
                         "warmest": round(max(means), 1), "coldest": round(min(means), 1), "reported": seen}


def main():
    ask = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ask.add_argument("--years", default="2020-2024"); ask.add_argument("--only"); ask.add_argument("--jobs", type=int, default=3)
    a = ask.parse_args()
    first, last = map(int, a.years.split("-"))
    places, path = json.loads((HERE / "places-and-views.json").read_text())["places"], HERE / "days-of-every-weather.json"
    done = json.loads(path.read_text())["places"] if path.exists() else {}
    wanted = [p for p in places if not a.only or p["id"] in a.only.split(",")]
    with multiprocessing.Pool(a.jobs) as pool:
        for name, found in pool.imap_unordered(count, [(p, first, last) for p in wanted]):
            if found:
                done[name] = {"years": a.years, **found}
            print(name, found and found["reported"] or "no reports", flush=True)
    path.write_text("{\n\"source\": \"NOAA Integrated Surface Database, hourly reports\",\n\"places\": {\n" + ",\n".join(f"{json.dumps(p['id'])}: {json.dumps(done[p['id']])}" for p in places if p["id"] in done) + "\n}\n}\n")


if __name__ == "__main__":
    main()

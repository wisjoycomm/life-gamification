#!/usr/bin/env python3
"""Counts the real weather of a place, for web/src/ui/focus/climate.ts.

  python3 count-the-weather-of-a-real-place.py STATION UTC_OFFSET LATITUDE LONGITUDE [--years 2020-2024] [--data FOLDER]

Example, Munich airport: ... 10866099999 1 48.354 11.786

It downloads the hourly reports of NOAA (public data, no key) into FOLDER (default .tmp/climate/data) and prints
  shares  for each weather 12 numbers, one a month: in how many of 1000 hours it is there
  parts   for each weather 4 numbers, in percent of its mean: night 22-5, morning 5-10, day 10-17, evening 17-22
  days    on how many days a year something rare was there or could be there
STATION is USAF and WBAN number in one. Find it by name or ICAO code in
https://noaa-isd-pds.s3.amazonaws.com/isd-history.csv (the third column is the name, the sixth the code).
"""
import argparse, collections, csv, datetime as D, math, os, re, urllib.request

BASE = "https://noaa-global-hourly-pds.s3.amazonaws.com"
HOUR = D.timedelta(hours=1)
WEATHERS = ("cloud", "wind", "mist", "drizzle", "rain", "storm", "snow", "dust", "heat")
DUSTY = re.compile(r"^(?:\+|-)?(?:DR|BL|VC)?(?:DU|SA|SS|DS)$")
CODE = re.compile(r"^(?:\+|-)?(?:MI|BC|PR|DR|BL|SH|TS|FZ)*(?:DZ|RA|SN|SG|PL|GR|GS|FG|BR|TS)+$")
part_of = lambda h: 0 if h >= 22 or h < 5 else 1 if h < 10 else 2 if h < 17 else 3


def sun_height(utc, lat, lon):
    """In degrees over the horizon."""
    n = (utc - D.datetime(2000, 1, 1, 12)).total_seconds() / 86400
    g, q = math.radians(357.529 + .98560028 * n), 280.459 + .98564736 * n
    way, tilt = math.radians(q + 1.915 * math.sin(g) + .02 * math.sin(2 * g)), math.radians(23.439)
    dec, ra = math.asin(math.sin(tilt) * math.sin(way)), math.atan2(math.cos(tilt) * math.sin(way), math.cos(way))
    turn, p = math.radians((280.46061837 + 360.98564736629 * n + lon) % 360) - ra, math.radians(lat)
    return math.degrees(math.asin(math.sin(p) * math.sin(dec) + math.cos(p) * math.cos(dec) * math.cos(turn)))


def read(row):
    """What one report says. Airports write a METAR text, mountain stations only numbers."""
    vis = int(row["VIS"][:6])
    vis = 99999 if vis == 999999 else vis
    said = re.search(r"(?:METAR|SPECI)\s+(?:COR\s+)?[A-Z]{4}\s+\d{6}Z\s+(.*)", row["REM"])
    if said:
        words = re.split(r"\b(?:TEMPO|BECMG|NOSIG|RMK)\b", said[1])[0].split()
        codes = " ".join(w for w in words if CODE.match(w))
        knots = max([max(int(m[1]), int(m[2] or 0)) * (1.944 if m[3] == "MPS" else 1)
                     for m in (re.match(r"^(?:\d{3}|VRB)(\d{2,3})(?:G(\d{2,3}))?(KT|MPS)$", w) for w in words) if m] or [0])
        closed = any(w[:3] in ("OVC", "BKN") or w[:2] == "VV" for w in words)
        sand = [w for w in words if DUSTY.match(w)]
        dust, sandstorm = bool(sand), any(w[-2:] in ("SS", "DS") or w[:2] == "BL" and vis <= 1000 for w in sand)
        ice, storm, snow, rain, drizzle = (any(c in codes for c in cs) for cs in (("GR", "GS"), ("TS",), ("SN", "SG"), ("RA",), ("DZ",)))
    else:
        code = int((row.get("MW1") or "0")[:2] or 0)
        speed = int(row["WND"].split(",")[3])
        knots = 0 if speed == 9999 else speed / 10 * 1.944
        cover = (row.get("GF1") or "99")[:2]
        closed = cover in ("06", "07", "08", "09")
        ice, storm = code in (87, 88, 89, 90, 96, 99), code in (17, 29) or 91 <= code <= 99
        # Some automatic stations use another table, in which the numbers of a dust storm mean fog. Dust needs dry air.
        warm, dew = (int(row[c][:5]) for c in ("TMP", "DEW"))
        arid = 9999 not in (warm, dew) and warm - dew > 80
        dust, sandstorm = arid and (6 <= code <= 9 or 30 <= code <= 35), arid and 30 <= code <= 35 and vis <= 1000
        snow, rain, drizzle = 70 <= code <= 79 or code in (85, 86), 60 <= code <= 69 or 80 <= code <= 84, 50 <= code <= 59
    return dict(ice=ice, storm=storm, snow=snow, rain=rain, drizzle=drizzle, vis=vis, knots=knots, closed=closed,
                dust=dust, sandstorm=sandstorm, warm=-99 if row["TMP"][:5] == "+9999" else int(row["TMP"][:5]) / 10)


def kind(reports):
    has = lambda what: any(r[what] for r in reports)
    for what in ("storm", "snow", "rain", "drizzle"):
        if has(what):
            return what
    if has("dust"):
        return "dust"
    if min(r["vis"] for r in reports) < 1000:
        return "mist"
    if max(r["knots"] for r in reports) >= 17:
        return "wind"
    if max(r["warm"] for r in reports) >= 35:
        return "heat"
    return "cloud" if sum(r["closed"] for r in reports) * 2 >= len(reports) else "clear"


def main():
    ask = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ask.add_argument("station"); ask.add_argument("offset", type=float); ask.add_argument("lat", type=float); ask.add_argument("lon", type=float)
    ask.add_argument("--years", default="2020-2024"); ask.add_argument("--data", default=".tmp/climate/data")
    a = ask.parse_args()
    first, last = map(int, a.years.split("-"))
    os.makedirs(a.data, exist_ok=True)
    hours = collections.defaultdict(list)
    for year in range(first, last + 1):
        path = os.path.join(a.data, f"{a.station}-{year}.csv")
        if not os.path.exists(path):
            urllib.request.urlretrieve(f"{BASE}/{year}/{a.station}.csv", path)
        with open(path) as file:
            for row in csv.DictReader(file):
                hours[(D.datetime.fromisoformat(row["DATE"]) + D.timedelta(hours=a.offset)).replace(minute=0, second=0)].append(read(row))
    kinds = {t: kind(r) for t, r in hours.items()}
    years = len({t.date() for t in kinds}) / 365.25
    per_month, per_part = collections.Counter(t.month for t in kinds), collections.Counter(part_of(t.hour) for t in kinds)
    print("shares")
    for w in WEATHERS:
        print(f"  {w}: [" + ", ".join(str(round(1000 * sum(k == w and t.month == m for t, k in kinds.items()) / max(1, per_month[m]))) for m in range(1, 13)) + "],")
    print("parts")
    for w in WEATHERS:
        mean = sum(k == w for k in kinds.values()) / len(kinds)
        if mean:
            print(f"  {w}: [" + ", ".join(str(round(100 * sum(k == w and part_of(t.hour) == p for t, k in kinds.items()) / max(1, per_part[p]) / mean)) for p in range(4)) + "],")
    bow, dark = set(), set()
    for t, reports in hours.items():
        sun = sun_height(t - D.timedelta(hours=a.offset) + HOUR / 2, a.lat, a.lon)
        opened = any(not r["closed"] for r in reports)
        if opened and 0 < sun < 42 and any(r["rain"] or r["storm"] for r in (hours.get(t - HOUR, []) + reports)[-3:]):
            bow.add(t.date())
        if opened and sun < -12 and kinds[t] in ("clear", "wind"):
            dark.add(t.date())
    found = lambda test: len({t.date() for t, r in hours.items() if any(map(test, r))}) / years
    print(f"days a year: rainbow possible {len(bow) / years:.0f}, clear dark night {len(dark) / years:.0f}, ice from the sky {found(lambda r: r['ice']):.1f}, "
          f"sandstorm {found(lambda r: r['sandstorm']):.1f}, "
          f"blizzard {found(lambda r: r['snow'] and r['knots'] >= 30 and r['vis'] <= 800):.1f}, " + ", ".join(f"{w} {len({t.date() for t, k in kinds.items() if k == w}) / years:.0f}" for w in WEATHERS))


if __name__ == "__main__":
    main()

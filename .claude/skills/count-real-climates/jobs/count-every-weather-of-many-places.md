# Count every kind of weather of many places

`.tools/count-real-climates/places-and-views.json` lists the real places of the garden, built and planned: climate, station, tree and views. This job counts on how many days a year each of them has each kind of weather, 2020 to 2024, from the hourly reports of NOAA.

1. Add or change a place in `places-and-views.json`. Find the station as in `count-the-weather-of-a-real-place.md`, with reports up to now. Take one with an ICAO code if there is one: it reports more kinds.
2. Count. All 56 places take about a minute with `--jobs 4`. It keeps no downloads.
   ```bash
   python3 .tools/count-real-climates/count-every-weather-of-many-places.py --only merzouga,gobi
   ```
   Without `--only` it counts all.
3. It writes `days-of-every-weather.json`. Look whether the numbers make sense: a station writes only what it can see, and some lack the sky or the weather. Kinds without any report (aurora, petals, a sea of clouds) are not counted.
4. Write the sheet again (skill `keep-the-numbers-sheet-in-step-with-the-app`).

The app does not read these files. For a place in the app, run the other job: it prints the shares by month that `CLIMATES` needs.

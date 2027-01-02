# Count the weather of a real place

Each place in `web/src/ui/focus/climate.ts` stands for a real one, and its weather comes from the hourly reports of the nearest airport (NOAA, public data).

1. Find the station. Column 3 of [isd-history.csv](https://noaa-isd-pds.s3.amazonaws.com/isd-history.csv) is the name, column 6 the ICAO code; columns 1 and 2 joined are its number.
2. Count, with the hours from UTC, the latitude and the longitude. It downloads five years, about 30 MB.
   ```bash
   python3 .tools/count-real-climates/count-the-weather-of-a-real-place.py 10866099999 1 48.354 11.786
   ```
   It also counts `dust`, `heat` (from 35 °C) and days with a `sandstorm`. Copy those only where the place has them.
3. Copy `shares`, `parts` and `days` into the new entry of `CLIMATES`. `-h` says what each number means.
4. Check by hand what no station reports: meteors, petals, and the aurora. A station without staff often misses thunder and hail; then take the days of the nearest one that has them, and say so in a comment.
5. Run `npx vitest run src/ui/focus/climate.test.ts` in `web/`. It plays 120 years and says when something comes too often.
6. Delete the downloads in `.tmp/climate/`.

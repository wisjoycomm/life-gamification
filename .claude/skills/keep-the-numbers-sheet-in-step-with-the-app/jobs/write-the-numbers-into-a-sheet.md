# Write the numbers into the sheet

The sheet is [Vườn tập trung: tỉ lệ và chỉ số](https://claude.ai/artifact/4q3vNHKF8EtDxegPdXzabF). Every number comes from the code; the app never reads the sheet. The flow and the rules are in `.docs/focus-garden-flow.md`, the screens in the FigCraft file.

1. When the app gets a place: set `built` in `.tools/count-real-climates/places-and-views.json` to its ID there, and `drawn` to how many of its views it has if that is more than one. When it gets a kind of weather: put its ID into `KINDS` of the script. A new kind of flower or bird visit needs a name in `BEARS` or `STORY`, else the script stops with its ID.
2. Write the file (about 10 seconds; needs `openpyxl`):
   ```bash
   python3 .tools/keep-the-numbers-sheet-in-step-with-the-app/write-the-numbers-into-a-sheet.py .tmp/sheet/so-lieu.xlsx
   ```
   `node .tools/keep-the-numbers-sheet-in-step-with-the-app/read-the-numbers-from-the-app.mjs` prints the same numbers as JSON, for a quick look.
3. Check that no formula fails: `soffice --headless --convert-to xlsx --outdir .tmp/sheet/calc .tmp/sheet/so-lieu.xlsx`, then look for cells that begin with `#` (openpyxl with `data_only=True`).
4. Put it into the sheet. For one or two numbers, edit the cells. For more: look with `readSheets` whether someone else changed the sheet since, and ask if so. Upload the file to the artifact, `importFile` it (the docs guide `topic.sheets-import`), then delete the old pages and give the new ones their names. Without the Claude tools: send the .xlsx file.
5. An import makes new pages with new addresses. `readSheets` gives the `linkFragment` of each: write them into the last lines of `.docs/focus-garden-flow.md`.
6. Remove `.tmp/sheet`.

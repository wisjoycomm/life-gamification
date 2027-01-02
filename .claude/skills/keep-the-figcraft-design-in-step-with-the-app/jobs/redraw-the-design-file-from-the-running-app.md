# Redraw the design file from the running app

1. When a screen came, went, or is reached another way: change the list in `.tools/keep-the-figcraft-design-in-step-with-the-app/screens-and-flow.mjs` first (the screens, the rows, the arrows, the words above a screen). When a rule of the Focus session changed (`web/src/store/focus.ts`): change the words in `states-and-cases.mjs` beside it, which holds page A (states, numbers, open questions) and page B (each case, step by step). Rows and cases carry a `ref` to their part of `.docs/focus-garden-flow.md` and to the code: keep both true. `links.mjs` holds the addresses of the docs, the sheet and the code, which stand as text on every page.
2. Build and start the web app on a free port (`npm run build`, then `npx next start -p 3115 -H 127.0.0.1` in `web/`). The account server is not needed.
3. Draw. It takes about three minutes with four cores, so run it in the background:
   ```bash
   NODE_PATH=$(npm root -g) node .tools/keep-the-figcraft-design-in-step-with-the-app/draw-the-running-app-into-the-design-file.mjs --url http://127.0.0.1:3115
   ```
   It stops without writing when a screen fails, and names the screen. It replaces every page but `System, Octalysis & Flow`, so what someone drew by hand on the other pages is lost: ask first if the file has such work.
4. Look at the result without FigCraft:
   ```bash
   NODE_PATH=$(npm root -g) node .tools/keep-the-figcraft-design-in-step-with-the-app/show-the-design-file-as-pictures.mjs --scale 0.5
   ```
   `.tmp/design-file/page-1.png` has the states, `page-2.png` the cases, `page-3.png` the way through all screens. `.tmp/design-file/S3.png` and so on are the app's own screens to compare with. These pictures do not wrap long texts, FigCraft does.
5. Write the layout docs again: `node .tools/extract-figcraft-layout/extract.js .tmp/design-file/document.json .docs/design-layout`. Then remove `.tmp/design-file`.

What the file can hold: FigCraft's format has no public description, so the script uses only the kinds of nodes and fields that were in the file when a person made it. Arrows are therefore drawn lines, not prototype links, and the garden is flat shapes, not an image.

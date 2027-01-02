# Photograph the garden tree as it grows

Drawing code cannot be checked by a test. This puts pictures of the garden on one sheet: a row for each kind of tree, a column for each age. Look for a jump between two ages, a hard edge, or a color that does not fit the time of day.

1. Start the app in the background. Open it as `localhost`: the dev server blocks `127.0.0.1`.
   ```bash
   cd web && npx next dev --turbopack -p 3111
   ```
2. Run this from the repo root, and then open the picture. Forty small pictures take about a minute.
   ```bash
   node .tools/check-the-web-app-in-a-browser/photograph-the-garden-tree-as-it-grows.mjs --url http://localhost:3111 --out .tmp/<task>/growth.png
   ```
3. Ask for the part you changed. `-h` lists all options.
   - Between two stages: `--species willow --at 0.17,0.2,0.23,0.26,0.3`
   - The five landscapes by day and night: `--at 1 --biome hills,lake,zen,cliff,beach --hour 10,17.6,21 --size 390x760 --forest 14`
   - Several lands of one landscape: `--at 0.5 --biome lake --land 11,222,3333,44444`
   - One region from its four sides: `--at 0.3 --biome zen --view 0,1,2,3`
   - Details: `--scale 2 --crop 0,150,420,330`
   - Weather: `--weather rain`, or several such as `--weather snow,hail,aurora` (`-h` lists all)
   - A tree that was given up: `--withered`. How it withers and comes back: `--at 0.6 --wilt 1,0.85,0.7,0.55,0.4,0.2,0`
   - A dead tree, all dried up: `--dead`. How it dies, in real time: `--at 0.6 --dies 0,4,8,12,30` (the browser here is slow, so it takes about twice as long as on a phone)
4. Stop the app, and run `git checkout -- web/next-env.d.ts` if it changed.

The browser here draws without a graphics card, so the pictures say nothing about speed. It exits with 1 when the page threw an error.

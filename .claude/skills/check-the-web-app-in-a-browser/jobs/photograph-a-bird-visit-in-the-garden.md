# Photograph a bird visit in the garden

Use it after a change to `visits.ts` or `garden-visitors.ts` in `web/src/ui/focus/`. It calls one bird and puts its whole visit on one sheet. Look for a bird that jumps, lands without braking, floats above the grass, or is hard to see in it.

1. Start the app with the DEV button: `npm run dev` in `web/`, or build with `NEXT_PUBLIC_LIFEOS_CHEATS=1 npm run build` and start that.
2. Run this from the repo root, and then open the picture:
   ```bash
   NODE_PATH=$(npm root -g) node .tools/check-the-web-app-in-a-browser/photograph-a-bird-visit-in-the-garden.mjs --url http://localhost:3000 --guest owl --story hunt --night --every 1700 --out .tmp/<task>/owl.png
   ```
   A nest takes longest, about 100 seconds: `--guest robin --story nest --shots 15 --every 5200`. `-h` lists all options.
3. Stop the app, and run `git checkout -- web/next-env.d.ts` if it changed.

The browser here draws without a graphics card, so everything moves two to three times slower than on a phone. It exits with 1 when the page threw an error.

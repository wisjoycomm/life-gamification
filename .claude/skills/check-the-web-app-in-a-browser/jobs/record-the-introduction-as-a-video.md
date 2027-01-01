# Record the introduction as a video

Use it when someone wants the introduction as a file, for a store page, a post or a review. The app itself plays no video: `web/src/ui/onboarding/index.tsx` directs the player's own garden, so it fits every language and screen by itself. This records what it does. Run it again after a change, or with a new language, instead of editing a video.

1. Build and start the app without the DEV button: `npm run build` and `npm start` in `web/`.
2. Run this from the repo root:
   ```bash
   NODE_PATH=$(npm root -g) node .tools/check-the-web-app-in-a-browser/record-the-introduction-as-a-video.mjs --url http://localhost:3000 --lang vi,en --size phone,desktop --out .tmp/introduction-video
   ```
   One file for each language and size. `-h` lists the sizes, and the options for the tree, the land and the goal that is typed.
3. Stop the app, and run `git checkout -- web/next-env.d.ts` if it changed.

A video takes about four minutes, because the app waits for every picture; that is what keeps it smooth on a slow computer. There is no sound in it. It exits with 1 when the page threw an error.

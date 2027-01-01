# Look for broken layout on every screen

The same text can be much longer in the other language, and a small phone has little room. It also finds a canvas on which a finger cannot scroll the page.

1. Build the app and start it in the background. The account server is not needed.
   ```bash
   cd web && npm run build && npx next start -p 3100 -H 127.0.0.1
   ```
2. Run this from the repo root. It takes one to two minutes.
   ```bash
   node .tools/check-the-web-app-in-a-browser/look-for-broken-layout-on-every-screen.mjs --url http://127.0.0.1:3100
   ```
   It ends with `No problems`, or prints one line for each: language, screen size, screen, what is wrong, the text and its element.
3. With `--shots .tmp/<task>/shots` it also saves a picture of each screen. Look at the ones you changed: the script does not notice a wrong color or an ugly line break.
4. Stop the app, and run `git checkout -- web/next-env.d.ts`: the build rewrites that file.

It sees each screen only as a new player first opens it. Look at filled forms, results and messages yourself.

When it stops with timeouts at the garden, the computer is too slow for four gardens together: add `--at-once 2` (about three minutes).

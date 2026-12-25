# Play through the app with the account server

The unit tests check the web and the server apart. This plays with both together, in real browsers.

1. Build the app. The script starts it itself, together with an account server that it builds from `server/`.
   ```bash
   cd web && npm run build
   ```
2. Run this from the repo root. It takes about 40 seconds.
   ```bash
   node .tools/check-the-web-app-in-a-browser/play-through-the-app-with-the-account-server.mjs
   ```
   It ends with `No problems`, or prints one line for each part that failed: the part, the step and what was wrong. A part stops at its first failure. `--only party` plays one part (`-h` lists them).
3. When a step fails, look at the pictures of `--shots .tmp/<task>/shots`, and at the server's output in `.tmp/play-through/<part>.log`. Delete that folder afterwards: only a run without problems removes it.
4. Run `git checkout -- web/next-env.d.ts`: the build rewrites that file.

It reads the English texts of the screens, so a changed text can also make a step fail. Then correct the script.
Not part of it: a real push service, a click on the notification, the real Steam and the real Claude API (the script stands in for the last two). Try those by hand.

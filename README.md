# LifeOS RPG

A local-first web app that turns real life into a role-playing game. You finish quests and focus sessions, and eight real-life stats grow: strength, endurance, mobility, thinking, self-control, craft, relationships and purpose.

It opens without a connection, installs like an app and needs no account. An account is optional and lets several devices share one character. The app is in English and Vietnamese.

## Run it

You need [Docker](https://docs.docker.com/get-docker/).

```bash
docker compose up -d --build
```

Then open <http://localhost:3000>.

For phones and other computers you need an `https://` address, because browsers allow signing in, installing and offline use only there. How to set that up, how to update and how to back up: [self-host guide](.docs/self-host-and-monetization.md#4-run-web-and-server-yourself).

## What is in it

- **Plan:** quests for each day. Prove them with a timer or a short written answer, or just tick them off for less XP.
- **Focus Garden:** a focus timer that grows trees. Every grown tree stays in your collection, beside an album of all 43 kinds. With an account, up to eight friends can focus together, see each other and cheer.
- **Rank-Up:** a stat stops at a ceiling until you pass a short test. If you want, AI writes new questions and reads your answer. That needs an account, and a key for the Claude API on the server.
- **Rust:** from level 3 on, a stat you leave alone for a week or two goes down a little each day. Rest Days, weekly goals and a slower tempo protect it, and after losing a level you earn 1.5 times the XP for three days.
- **Daily reminder:** one notification on days when you have done nothing yet, or a calendar file if you have no account.
- **SOUL and Friends:** a journal and a diary about people, encrypted on your device with your own password.
- **Boss Raid:** your party fights one wyrm a week, together or alone. Each day on which you earn XP gives you a fight, and all eight of your real stats count in it. Needs an account.
- **Steam:** link your account and set a limit for your weekly playtime. A week within it gives WIS XP. Needs an account, and a key for Steam on the server.
- **Reports and Game Hub:** weekly to yearly summaries, and Ink Dungeon, a mini-game that uses your real stats. Ink Dungeon needs an account.

What works today and what is only planned: [game design](.docs/game-design.md).

## Develop

You need Node 22 or newer. Go 1.27 is only needed for accounts.

```bash
cd web && npm ci && npm run dev
```

In a second terminal, for accounts:

```bash
mkdir -p .tmp && cd server && LIFEOS_DB_PATH=../.tmp/dev.db go run ./cmd/server
```

Before you push, run what CI runs:

```bash
cd web && npm run typecheck && npm test
```

```bash
cd server && gofmt -l . && go vet ./... && go test ./...
```

| Folder | Holds |
|---|---|
| `web/` | The app: Next.js, TypeScript, PixiJS |
| `mobile/` | The Android app around `web/`: Capacitor. How to build and install it: [`.docs/mobile-app.md`](.docs/mobile-app.md) |
| `server/` | Accounts, sync, co-op party, Boss Raid, Steam, AI and reminders: Go, SQLite |
| `spec/` | Test cases that both rule engines must pass |
| `.docs/` | Design, architecture, security. Start at [`.docs/README.md`](.docs/README.md) |
| `design/` | Screen designs |

The game rules exist twice, in `web/src/core-engine/` and `server/internal/engine/`. Change a rule in both, and add the case to `spec/`.

Every text a player sees is written in both languages, next to the screen that shows it. How to add one: [Languages](.docs/ui-design.md#languages).

## License

[AGPL-3.0](LICENSE). You may use, change and share it. If other people use your changed version over a network, you must offer them its source. The fonts Inter and Playfair Display have their own license, the SIL Open Font License (`web/src/config/themes/`).

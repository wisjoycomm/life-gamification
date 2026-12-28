# UI Design System & Screen Specification — LifeOS RPG

Visual Source of Truth: [`design/lifeos-rpg-screens.figcraft`](../design/lifeos-rpg-screens.figcraft)

## 1. Default Theme: Simple Warm Paper & Ink (`warm-paper`)
Designed for daily habit tracking without neon eye fatigue. All colors live as CSS custom properties on `<html data-theme="...">` ([`web/src/config/themes/themes.css`](../web/src/config/themes/themes.css#L32-L160)) and the theme setter updates that attribute directly ([`web/src/config/themes/index.ts`](../web/src/config/themes/index.ts#L73-L104)).

| Token | Hex | Usage |
|---|---|---|
| `--bg-paper` | `#FAF8F4` | App screen background |
| `--bg-card` | `#FFFFFF` | Primary surface cards (`1px solid #E5DFD3`) |
| `--bg-well` | `#F3EFE7` | Desktop sidebar, inset wells, inactive pills |
| `--bg-garden` | `#EFEAE0` | Focus Garden stage base surface |
| `--bg-overlay` | `#E8E3D9` | Elevated popups & overlay surfaces |
| `--border-hairline` | `#E5DFD3` | Card borders (`--border-divider: #EDE8DD` for list row dividers) |
| `--ink-primary` | `#1C1917` | Headings, body, primary solid buttons |
| `--ink-secondary` | `#57534E` | Metadata & descriptions |
| `--ink-muted` | `#8C857B` | Section kickers & inactive nav labels |
| `--accent-sage` | `#2D6A4F` | Positive progress, Buffs, Total Sum Gate (`#E9F5EE` bg / `#B7DEC9` border; `--accent-brand: #2D6A4F`) |
| `--accent-ochre` | `#B45309` | Bottleneck stat, Cooling contact, Daily Mystery Card (`#FEF5E7` bg / `#F3D19C` border) |
| `--accent-brick` | `#B91C1C` | Hardcore mode, Boss HP, True Demotion (`#FDECEC` bg / `#F2B8B5` border) |
| `--accent-indigo` | `#3730A3` | Mana, Game Hub, Rank-Up Test ready, Personal Vault (`#EEF0FF` bg / `#C7CCF5` border) |

### App Icon
`web/src/app/icon.svg`: the octagon radar in Warm Paper colors. `web/src/app/apple-icon.png`, `web/src/app/favicon.ico` and `web/public/icons/` are drawn from it, so draw them again when it changes. The maskable one is the same picture without round corners, and the octagon stays inside the circle Android may cut.

### Typography
Self-hosted `@font-face` WOFF2 bundles in [`web/src/config/themes/themes.css`](../web/src/config/themes/themes.css#L1-L30):
- **Display Headings:** `Playfair Display` (`700`, `Georgia, serif` fallback) — screen titles (`Focus Garden`, `Weekly Plan`, `Level 3 Reached`).
- **UI Body & Controls:** `Inter` (`400–700`, `system-ui, sans-serif` fallback).
- **Vietnamese letters** of both fonts are in files of their own (`*-vietnamese.woff2`). The browser loads them only when a page shows such a letter.
- **Metrics, Timers & Tags:** `Liberation Mono` / `"Courier New"` / `ui-monospace` (`tabular-nums`).

### Languages
The app is in English and Vietnamese (`languages` in [`core-engine/text.ts`](../web/src/core-engine/text.ts)).
- **Which one is on** ([`config/language.ts`](../web/src/config/language.ts)): the one chosen on this device, or else the first language of the browser that the app has, or else English. The switch ([`language-switch.tsx`](../web/src/ui/settings/language-switch.tsx)) is on top of Onboarding and Settings, and changes the whole app at once, also in other tabs. A backup does not hold the choice.
- **Where the texts are:** a screen keeps its own in `const text = { en: {...}, vi: {...} }` at the top of its file and shows `text[useLang()]`. Quests, questions, values, seeds and other lists hold a `LangText` (`{ en, vi }`) in each text field. A message kept in React state is a key or a `LangText`, never a finished sentence, so it follows the switch.
- **A new text** needs both languages. TypeScript reports a missing one, and [`ui/bilingual.test.ts`](../web/src/ui/bilingual.test.ts) finds texts outside these lists and texts in the wrong language. A longer text can break a layout: [this script](../.tools/check-the-web-app-in-a-browser/look-for-broken-layout-on-every-screen.mjs) opens every screen in both languages and four sizes and reports it.
- **First paint:** the pages are built in English. For another language a script in `<head>` hides the page until React has put the right texts in, at most 3 seconds.
- **The same in both:** names such as `Focus Garden`, `Rank-Up` and `SOUL`, the stat codes, the dev tools, and every value that is stored or sent to the server. Quests and seeds are stored by ID, so they change with the language. Principles, goals and dreams made from a template are the player's own text and stay as they were saved.

### Optional Switchable Skins
Catalogued in [`web/src/config/themes/index.ts`](../web/src/config/themes/index.ts#L24-L67) and mirrored to Focus Garden palettes in [`web/src/ui/focus/garden-palette.ts`](../web/src/ui/focus/garden-palette.ts#L37):
1. `warm-paper` — *Warm Paper* *(Default light)*
2. `minimal-white` — *Minimal White* (`#FFFFFF` canvas, `#0F172A` ink, `#0284C7` accent)
3. `sakura-parchment` — *Sakura Parchment* (`#FDF7F5` blossom cream, `#2C1D1F` ink, `#C45B6E` rose accent)
4. `forest-moss` — *Forest Moss* (`#0F1A16` botanical dusk, `#EDF5EF` ink, `#6EE7B7` emerald accent)
5. `tarot-arcana` — *Tarot Arcana* (`#130E1C` plum parchment, `#F9EFDF` ink, `#D4AF37` antique gold)
6. `solo-dark` — *Solo Dark* (`#0B101B` slate HUD, `#EEF5FF` ink, `#22D3EE` cyan accent)

### Customizable Octagon Radar Skins
Configured in [`web/src/config/octagon-skins.ts`](../web/src/config/octagon-skins.ts#L3-L315) with 5 skins (`tier-rpg` *RPG Tiers* `0.0–6.0` `VALUE_TIERS` grading, `paper-ink` *Paper & Ink*, `astral-gold` *Celestial Gold*, `cyber-neon` *Arcane Neon*, `sakura-bloom` *Sakura Watercolor*) plus independent presets for Radar (`octagon / circle / arcane / minimal`), Line (`sharp / smooth / double / glow`), and Node (`orb / diamond / star / ring`) styles, rendered with PixiJS ripple/mote FX ([`web/src/ui/status/octagon-renderer.ts`](../web/src/ui/status/octagon-renderer.ts#L52-L75)) and an interactive axis inspector ([`web/src/ui/status/OctagonStage.tsx`](../web/src/ui/status/OctagonStage.tsx#L304-L346)).

---

## 2. Mobile PWA (`390×844`) & Desktop (`1440×900`) Screens

### Mobile Bottom Bar (`Garden · SOUL · Menu`)
The app opens on `Garden` (`#focus`). `Status`, `Hub`, `PROF` and `Rank-Up` are frozen: nothing on screen leads to them, and only their address opens them. The `S1` and `S2` entries below still describe those screens and `Plan`.
Implemented in [`web/src/ui/shell/app-shell.tsx`](../web/src/ui/shell/app-shell.tsx#L150-L226) & [`web/src/ui/shell/navigation.ts`](../web/src/ui/shell/navigation.ts#L4-L29):
1. **`S1 · Status`** ([`status.tsx`](../web/src/ui/status/status.tsx#L73-L126), [`OctagonStage.tsx`](../web/src/ui/status/OctagonStage.tsx#L171-L349)): Hero header (`Level`, `Peak Level`, `Tempo`, status label `● Local ready` or the sync state (`Sync on`, `Offline · 2 waiting`, `Signed out`...) linking to `Settings → Account`, `Reports` link on mobile), **PixiJS 8-Axis Octagon Stage (with SVG fallback)** framing `-1.0` to `5.0` with `5.1–6.0` genius breakout piercing past the outer ring, interactive axis click/keyboard inspector, and customizable Octagon skins (highlights minimum bottleneck in Ochre & Rank-Up ready stat in Indigo), **Anti-Imbalance Level Gates** (`Sum >= 18+(L-2)*8` & `Min >= L`), what idle days cost and which stats rust soon ([`rust-report.tsx`](../web/src/ui/status/rust-report.tsx)), **CD7 Daily Mystery Card** ([`mystery-card.tsx`](../web/src/ui/status/mystery-card.tsx#L28-L52)), Buffs strip with the Mystery Seeds and Hub Tickets the player holds, quick link to `SOUL` & `PROF`.
2. **`S2 · Plan`** ([`plan/index.tsx`](../web/src/ui/plan/index.tsx#L82-L517)): **Tempo Mode** (`Normal / Sprint / Recovery`), **Cheat Day** trigger, **Daily Execution Score (`0–100`, `Rank S/A/B/C/D`)**, **Weekly Quota** summary (`Exercise · Focus · Friends · Rest`) with the **Rest Day** button, **Rank-Up Test** callout banner, **8-Axis Daily Quest Deck** (`Priority` / `All 8` / per-axis filter chips, `Reroll`, Proof-Type selector `0.65×–1.2×` + live Rubric scoring, deep links), sealed/open **CD7 Mystery Card** quest that names the item it holds, a link to the daily reminder, and **Quick Log** form *(per-row `Reschedule` UI button not yet surfaced)*.
3. **`S3 · Focus`** ([`focus/index.tsx`](../web/src/ui/focus/index.tsx#L119-L475), [`garden-pcg.ts`](../web/src/ui/focus/garden-pcg.ts#L5-L1792)): **PixiJS Painterly 2.5D Living Focus Garden** (5 species × 26 color variants, 6 rare mutations @ `18%`, 6 animated tree wonders @ `12%`, the newest 36 grown trees behind the growing one, 5 biomes `Hills / Lake / Zen / Cliff / Beach`, GLSL solar/lunar sky + synodic moon phase + swaying grass + tree rim-lighting, shake/rustle leaf physics, Zen mode + Web Audio pink-noise wind, HiDPI canvas with SVG fallback, `Strict Lock` `25s` away withers the tree and costs `0.1 WIS` once a day, the screen stays on during a session where the browser allows it, Mystery Seeds plant a tree with its own colors, pills show party members who are focusing now), `tabular-nums` timer (`25m / 50m / 90m`), an activity picker (`Train the body · Deep work · Create · Calm · Connect`; no stat is named) and 1-line output prompt. Under the timer a bar with a mark for each growth stage, and what comes next. The badge `Collection` leads to all trees, but not while a session runs. [Local completion](../web/src/store/focus.ts) grows a tree, awards XP and fills the weekly quota; it does not call the server timer.
4. **`S7 · SOUL Chronicle`** ([`soul/index.tsx`](../web/src/ui/soul/index.tsx#L97-L789), [`soul-guide.ts`](../web/src/core-engine/soul-guide.ts#L13-L476)): Optionally vault-protected Identity/Avatar badge *(initials only)*, **ACT & Schwartz Values Compass** (`12` value cards + Socratic prompts), **Way of Life** (`3–5` principles), **WOOP Life Goals** (`Outcome`, `Obstacle`, `If-Then` + 4 templates) with progress bars, **Bucket List** (`12`-item `<5m` Fogg starter pack + Memory Entry + unconnected `onBucketCrossed` hook), and **SDT Weekly Alignment Check-in** (one XP award per UTC day). Above the vault, the octagon with no numbers or names, and a link to `Reports`. When locked, the Personal Vault card renders inline inside the tab body so bottom navigation remains accessible.
5. **`Menu` Drawer** ([`app-shell.tsx`](../web/src/ui/shell/app-shell.tsx#L150-L226)): Bottom-sheet menu on the 3rd bottom-bar slot: **`Plan`**, **`Friends`** and **`Settings`**.

### Secondary Screens & Overlays
- **Collection** (`#trees`, [`trees/index.tsx`](../web/src/ui/trees/index.tsx#L164-L205)): opens from the badge in the garden and belongs to the `Focus` tab. Two tabs: **Your trees** (every grown tree as a picture with its name, date and rarity, from 7 trees on with filters and an order) and **Album** (all 43 kinds in 7 sections, with how many of each the player has; the ones not grown yet are pale). A tree opens in a [dialog](../web/src/ui/trees/tree-dialog.tsx#L59-L135): alive in the garden, tap to shake it, `Watch it grow`, a button for each of the six ages, `Night`, and arrows to the next tree. On a phone the tree stays at the top while the rest scrolls under it. In the album the same dialog mixes species, colors, forms and wonders and says how rare they are.
- **Onboarding** ([`onboarding/index.tsx`](../web/src/ui/onboarding/index.tsx)): replaces the shell until a local character exists. Language switch, name, optional 8-question quiz, sign in to use an account's character on this device, or restore from a backup file.
- **`S4 · Hub`** ([`hub/index.tsx`](../web/src/ui/hub/index.tsx#L86-L230)): **Roblox-style Game Hub** showing injected SDK stats (`HP`, `ATK`, `CRIT`, `SOUL ULT`), the **Weekly Co-op Boss Raid** ([`raid-card.tsx`](../web/src/ui/hub/raid-card.tsx): the wyrm's health, the days left and the one thing the player can do now, such as sign in, start a party, fight or open the chest), 2×2 **Mini-Games Grid** (**playable `Ink Dungeon`** @ one Hub Ticket or `1 Mana` entry -> 8-room `d20` PixiJS crawl; `Camp Garden`, `Logic Trial`, `+ Your Game` static preview cards; signed out, `Ink Dungeon` is disabled with a sign-in link), **Steam** card ([`steam-card.tsx`](../web/src/ui/hub/steam-card.tsx): link an account, then this week's playtime against the weekly limit, the games, last week's result with its reward, and the latest achievements; when Steam hides the playtime, how to show it), plus desktop right-column `PROF` top-3 + `Monthly Paper Card`.
- **Boss Raid fight** ([`games/chronos-wyrm/index.tsx`](../web/src/games/chronos-wyrm/index.tsx), [`stage.ts`](../web/src/games/chronos-wyrm/stage.ts)): takes the place of the Hub's cards. The Chronos Wyrm coils around a clock whose red ring is its health and whose hand shows how much of the week is over (PixiJS, with a text instead where there is no WebGL, and still with reduced motion). Below it: three bars, what the last round did, what the wyrm does next and what helps against it, and the moves `Strike` / `Spell` / `Guard` / `Ultimate` with what each is worth now.
- **`S5 · Friends`** ([`friends/index.tsx`](../web/src/ui/friends/index.tsx#L63-L172)): **Co-op Social** header (who is focusing now, the Co-op streak) and the **party** ([`party-panel.tsx`](../web/src/ui/friends/party-panel.tsx)): start one, invite by link, cheer, leave; needs an account + **Personal Vault Status Banner** (`VAULT OPEN` / `VAULT OFF`) + optionally encrypted **CHA Relationship Diary** (`https://` profile link, closeness `1–5` slider, `Warmth / Respect / Friction` sentiment, interaction history, `>=14d` cooling reminder).
- **`S6 · Personal Vault Lock`** ([`vault/index.tsx`](../web/src/ui/vault/index.tsx#L192-L297)): Double-bordered paper card (rendered inline inside `SOUL` / `Friends` or via `#vault`) with biometric **Unlock with Face ID / Fingerprint**, Password + Recovery Key flow, auto-lock notice, and **Skip Vault** opt-out on first setup.
- **`S8 · PROF Skill Portfolio`** ([`prof/index.tsx`](../web/src/ui/prof/index.tsx#L66-L183)): Shape badge (`T-Shaped` / `Specialist` / `Polymath`), unlimited skills list via `/api/v1/skills` (`GET`/`POST`, needs an account; signed out it shows a sign-in link), `Rusty` (`>=7d`) indicators, artifact/certificate links, and Scenario Test / Proof buttons *(callbacks not yet passed by `AppShell`)*.
- **`S9 · Chronicle Reports & Shareable Card`** ([`reports/index.tsx`](../web/src/ui/reports/index.tsx#L34-L97), [`paper-card.tsx`](../web/src/ui/reports/paper-card.tsx#L23-L95)): `Weekly / Monthly / Yearly` tabs + framed SVG **Paper Card** (`CHA`, `SOUL`, `Level`, `Peak Level` strictly excluded) + 3× PNG export & invite link copy *(highlight feeds & invite URL await `AppShell` props)*.
- **`S10 · Rank-Up & Demotion Comeback`** ([`rankup/rankup.tsx`](../web/src/ui/rankup/rankup.tsx#L71-L352)): Interactive **Trials & Assessment Engine** (8-axis selector, 3-question `2 MCQ + 1 Rubric` Breakthrough Trial, and **8-Axis Calibration Quiz**), wax-seal Level-Up certificate (only when the current level is earned), and `True Demotion -> Comeback Pact (1.5x XP)` view (only while a pact is active). A pass raises the ceiling at once and is sent to the server as `rank_up_attempt`. With AI on: a button for new questions, a line that says who wrote them, a note at the written answer that says whether AI gets it, and "(marked by AI)" at its result. With AI off on a server that has it: one line with a link to Settings.
- **`D1` & `D2` Desktop Shells** ([`app-shell.tsx`](../web/src/ui/shell/app-shell.tsx#L171-L202), [`workspace-preview.tsx`](../web/src/ui/shell/workspace-preview.tsx#L38-L106), [`shell.css`](../web/src/ui/shell/shell.css#L45-L102)): Persistent left sidebar (`220px`) on `#F3EFE7` well showing all 9 views, Tempo/sync/Vault status, and D1 `WorkspacePreview` Plan/Focus/Friends widgets with live local data beside `Status` at `>=1180px`.
- **`Settings`** ([`settings/index.tsx`](../web/src/ui/settings/index.tsx#L108-L452)): language switch, then 8 tabbed groups (`Themes` for 6 app skins, `Octagon` for 5 skins + radar/line/node customization & `0.0–6.0` tier legend, `Vault` for enabling/disabling Personal Vault with local encrypt/decrypt migration, `Data` for player name, backup/restore and persistent storage, `Account` for sign-in, sync state, choosing between two characters and the actions the server did not accept ([`account-panel.tsx`](../web/src/ui/settings/account-panel.tsx)), `Reminder` for one notification a day or a calendar file ([`reminder-panel.tsx`](../web/src/ui/settings/reminder-panel.tsx)), `AI` to turn on AI in the Rank-Up Test, with what is sent and what never is ([`ai-panel.tsx`](../web/src/ui/settings/ai-panel.tsx)), and dev-only `Dev` tab toggling [`CheatPanel`](../web/src/ui/dev/cheat-panel.tsx#L123-L511) and linking to `#dev-trees` [`TreeCatalog`](../web/src/ui/dev/tree-catalog.tsx#L22-L264)).

---

## 3. Performance & Accessibility Rules
- Animate only `transform` and `opacity` on DOM transitions; PixiJS Layer 1 FX ([`web/src/pixi-engine/fx-overlay/index.ts`](../web/src/pixi-engine/fx-overlay/index.ts#L63-L81)) auto-sleeps its ticker when idle and respects `prefers-reduced-motion`.
- Native `<button>` / `<a>` controls, explicit form `<label>`s (`TextField`), `aria-live="polite"` on `StatValue` ([`web/src/ui/primitives/index.tsx`](../web/src/ui/primitives/index.tsx#L34-L36)), and `44×44px` minimum tap targets ([`web/src/ui/primitives/primitives.css`](../web/src/ui/primitives/primitives.css#L2-L9)).

---

## 4. Exact layout values
Per-screen frame trees (positions, sizes, fills, strokes, radii, fonts) for S1-S10, D1-D2: [`design-layout/`](design-layout/README.md).

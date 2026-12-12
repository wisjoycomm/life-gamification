# UI Design System & Screen Specification — LifeOS RPG

Visual Source of Truth: [`design/lifeos-rpg-screens.figcraft`](../design/lifeos-rpg-screens.figcraft)

## 1. Default Theme: Simple Warm Paper & Ink (`warm-paper`)
Designed for daily habit tracking without neon eye fatigue. All colors live as CSS custom properties on `<html data-theme="...">` so switching themes takes `0ms` with zero React re-renders.

| Token | Hex | Usage |
|---|---|---|
| `--bg-paper` | `#FAF8F4` | App screen background |
| `--bg-card` | `#FFFFFF` | Primary surface cards (`1px solid #E5DFD3`) |
| `--bg-well` | `#F3EFE7` | Desktop sidebar, inset wells, inactive pills |
| `--border-hairline` | `#E5DFD3` | Card borders; `#EDE8DD` for list row dividers |
| `--ink-primary` | `#1C1917` | Headings, body, primary solid buttons |
| `--ink-secondary` | `#57534E` | Metadata & descriptions |
| `--ink-muted` | `#8C857B` | Section kickers & inactive nav labels |
| `--accent-sage` | `#2D6A4F` | Positive progress, Buffs, Total Sum Gate (`#E9F5EE` bg / `#B7DEC9` border) |
| `--accent-ochre` | `#B45309` | Bottleneck stat, Cooling contact, Daily Mystery Card (`#FEF5E7` bg / `#F3D19C` border) |
| `--accent-brick` | `#B91C1C` | Hardcore mode, Boss HP, True Demotion (`#FDECEC` bg / `#F2B8B5` border) |
| `--accent-indigo` | `#3730A3` | Mana, Game Hub, Rank-Up Test ready, Personal Vault (`#EEF0FF` bg / `#C7CCF5` border) |

### Typography
- **Display Headings:** `Playfair Display` (`700`) — screen titles (`Focus Garden`, `Weekly Plan`, `Level 3 Reached`).
- **UI Body & Controls:** `Inter` (`400 / 500 / 600 / 700`).
- **Metrics, Timers & Tags:** `Liberation Mono` / `ui-monospace` (`tabular-nums`).

### Optional Switchable Skins
1. `warm-paper` *(Default)*
2. `minimal-white` (`#FFFFFF` canvas, `#0F172A` ink, `#0284C7` accent)
3. `sakura-parchment` (`#FDF7F5` blossom paper, `#2C1D1F` ink, `#C45B6E` rose accent)
4. `forest-moss` (`#0F1A16` botanical dusk, `#EDF5EF` ink, `#6EE7B7` emerald accent)
5. `tarot-arcana` (`#130E1C` plum parchment, `#D4AF37` antique gold)
6. `solo-dark` (`#0B101B` dark slate, `#22D3EE` cyan HUD)

### Customizable Octagon Radar Skins
Configured in [`web/src/config/octagon-skins.ts`](../web/src/config/octagon-skins.ts) with 5 skins (`tier-rpg` default RPG Tiers `0.0–6.0`, `paper-ink`, `astral-gold`, `cyber-neon`, `sakura-bloom`) plus independent presets for Radar (`octagon / circle / arcane / minimal`), Line (`sharp / smooth / double / glow`), and Node (`orb / diamond / star / ring`) styles.

---

## 2. Mobile PWA (`390×844`) & Desktop (`1440×900`) Screens

### 5 Mobile Bottom Bar Tabs (`Status · Plan · Focus · SOUL · More`)
1. **`S1 · Status`:** Hero header (`Level`, `Peak Level`, `Tempo`, `Health Sync` indicator, `Reports` link), **PixiJS 8-Axis Octagon Stage (with SVG fallback)** framing `-1.0` to `5.0` with `5.1–6.0` genius breakout piercing past the outer ring, interactive axis details, and customizable Octagon skins (highlights minimum bottleneck in Ochre & Rank-Up ready stat in Indigo), **Anti-Imbalance Level Gates** (`Sum >= 18+(L-2)*8` & `Min >= L`), **CD7 Daily Mystery Card** envelope, Buffs strip, quick link to Vault-protected `SOUL` & `PROF`.
2. **`S2 · Plan`:** **Tempo Mode** (`Normal / Sprint / Recovery`), **Cheat Day** trigger, **Weekly Quota** summary (`STR 2/3 · Focus 6.5/8h · Friends 2/3`), **Rank-Up Test** callout banner, crisp paper checklist with hairline dividers (`Must-Do` vows, `Health Sync` auto-verified items, `Reschedule` option), Quick Log bar.
3. **`S3 · Focus`:** **PixiJS Painterly 2.5D Living Focus Garden** (5 tree species, 5 biomes, solar/lunar sky lighting, rare mutations & animated tree wonders, shake/rustle physics, Zen mode + procedural wind audio, HiDPI canvas with SVG fallback, `Strict Lock` badge, live Co-op buddy pills), `tabular-nums` timer (`25m / 50m / 90m`), Target stat (`INT` / `PROF`), 1-line output prompt & `CD7` Mystery Seed drop preview.
4. **`S7 · SOUL Chronicle`:** Vault-protected Identity/Avatar card, **Way of Life** (3–5 principles), **Life Goals** progress bars, and **Bucket List** (crossing off a dream logs a Memory Entry and passes `SOUL` Rank-Up). When locked, the Personal Vault card renders inline inside the tab body so bottom navigation remains accessible.
5. **`More` Drawer:** Bottom-sheet menu on the 5th bottom-bar slot giving direct access from any mobile tab to **`Hub`**, **`Friends`**, **`PROF`**, and **`Settings`**.

### Secondary Screens & Overlays
- **`S4 · Hub`:** **Roblox-style Game Hub** showing injected SDK stats (`HP`, `ATK`, `CRIT`, `ULT`), Featured **Weekly Co-op Boss Raid** (`#23272A` calm storybook banner), 2×2 **Mini-Games Grid** (`Ink Dungeon`, `Camp Garden`, `Logic Trial`, `+ Your Custom Game`), and Phase 2 **Steam Bridge** card.
- **`S5 · Friends`:** Public **Co-op Social** header (no password needed to see live focusing friends) + **Personal Vault Status Banner** (`Unlocked for Session · Lock Now`) + encrypted **CHA Relationship Diary** (add any `https://` profile link, closeness slider, sentiment tag, interaction log, cooling reminder). When locked, the Personal Vault card renders inline inside the tab body.
- **`S6 · Personal Vault Lock`:** Double-bordered paper card (rendered inline inside `SOUL` / `Friends` bodies or via `#vault`, keeping bottom navigation visible) with biometric **Unlock with Face ID / Fingerprint** CTA + Password fallback + auto-lock notice + optional **Skip Vault** opt-out on first setup.
- **`S8 · PROF Skill Portfolio`:** Shape badge (`T-Shaped` / `Specialist` / `Polymath`), unlimited skills list with individual mastery, `Rusty` indicators, artifact/certificate links, and Scenario Test trigger.
- **`S9 · Chronicle Reports & Shareable Card`:** `Weekly / Monthly / Yearly` tabs + framed **Paper Card** preview (`Private Vault data strictly excluded`) + PNG export & invite link copy.
- **`S10 · Rank-Up & Demotion Comeback`:** Wax-seal Level-Up certificate + `True Demotion -> Comeback Pact (1.5x XP)` recovery view.
- **`D1` & `D2` Desktop Shells:** Persistent left sidebar (`220px`) on `#F3EFE7` well showing all 9 views, Tempo/Vault status, and multi-column workspace layouts.
- **`Settings`:** 4 tabbed groups (`Themes` for 6 app skins, `Octagon` for 5 skins + radar/line/node customization & `0.0–6.0` tier legend, `Vault` for enabling/disabling Personal Vault with local encrypt/decrypt migration, and `Dev` for the local development sandbox toggle).

---

## 3. Performance & Accessibility Rules
- Animate only `transform` and `opacity` (zero layout-thrashing animations).
- Native `<button>` / `<a>` controls, explicit form `<label>`s, `aria-live="polite"` on optimistic stat updates, and `44×44px` minimum tap targets on mobile.

---

## 4. Exact layout values
Per-screen frame trees (positions, sizes, fills, strokes, radii, fonts) for S1-S10, D1-D2: [`design-layout/`](design-layout/README.md).

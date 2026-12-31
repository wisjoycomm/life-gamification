# Design layout spec (from `design/lifeos-rpg-screens.figcraft`)

The screens in the file are drawn from the running app ([job](../../.claude/skills/keep-the-figcraft-design-in-step-with-the-app/jobs/redraw-the-design-file-from-the-running-app.md)). Source is a zip holding `document.json` + `thumbnail.png`. Regenerate these specs:
`unzip design/lifeos-rpg-screens.figcraft -d .tmp/fig && node .tools/extract-figcraft-layout/extract.js .tmp/fig/document.json .docs/design-layout`

## Files
- `tokens.generated.md`: every color and type style in the file, by usage count. Named tokens: [`../ui-design.md`](../ui-design.md) §1.
- `S0`..`S13a`.generated.md: mobile frames, 390 wide and as high as the whole screen, stroke `#D6CFC2` 1.5px, radius 28, clip. A letter is a state or a part of the screen with that number: `S3` is the garden, `S3a` the garden while a session runs.
- `S1`, `S4`, `S8`, `S10` are frozen: only their address opens them.
- `S12` was the More sheet, which the app no longer has. Its spec is from the old file.
- `D1`..`D3`.generated.md: desktop frames, 1440 wide.
- A painted picture (the garden, a tree) is one line, without its shapes.
- Each line: `type name @(x,y) W×H fill stroke radius clip "text" font style size/line-height`. x,y are relative to the parent node. Nested lines are children.

## Common values (read from the files)
- Mobile content uses a single 20px side gutter. Cards are generally 350px wide; specialized cards use their own fill, stroke and radius (for example, the S6/S10 overlays use `#E8E3D9`).
- Pills/buttons: radius 12-16, `#F3EFE7` fill, `#E5DFD3` stroke.
- Fonts: Playfair Display Bold (titles, 17-22px), Inter 10-15px (body, controls), Liberation Mono 9-13px (kickers, metrics, tags).
- Source has absolute positions only (no auto-layout); convert to flex/grid by grouping children by row.
- Page 4 contains only `Paper System & Octalysis` (1480×560) and `End-to-End Architecture Flow` (1480×400). Neither is an app screen.
- `D1` is `/#focus`, `D2` `/#soul`, `D3` `/#settings`. On desktop every view is a centered column above the same three tabs.

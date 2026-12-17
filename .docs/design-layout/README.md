# Design layout spec (from `design/lifeos-rpg-screens.figcraft`)

Source is a zip holding `document.json` + `thumbnail.png`. Regenerate:
`unzip design/lifeos-rpg-screens.figcraft -d .tmp/fig && node .tools/extract-figcraft-layout/extract.js .tmp/fig/document.json .docs/design-layout`

## Files
- `tokens.generated.md`: every color and type style in the file, by usage count. Named tokens: [`../ui-design.md`](../ui-design.md) §1.
- `S1`..`S12`.generated.md: mobile frames, 390×844, fill `#FAF8F4`, stroke `#D6CFC2` 1.5px, radius 28, clip.
- `S11` shows Settings with all six theme previews. Dev is development-only. `S12` shows the More sheet.
- `D1`, `D2`.generated.md: desktop frames, 1440×900.
- Each line: `type name @(x,y) W×H fill stroke radius clip "text" font style size/line-height`. x,y are relative to the parent node. Nested lines are children.

## Common values (read from the files)
- Mobile content uses a single 20px side gutter. Cards are generally 350px wide; specialized cards use their own fill, stroke and radius (for example, the S6/S10 overlays use `#E8E3D9`).
- Pills/buttons: radius 12-16, `#F3EFE7` fill, `#E5DFD3` stroke.
- Fonts: Playfair Display Bold (titles, 17-22px), Inter 10-15px (body, controls), Liberation Mono 9-13px (kickers, metrics, tags).
- Source has absolute positions only (no auto-layout); convert to flex/grid by grouping children by row.
- Page 3 contains only `Paper System & Octalysis` (1480×560) and `End-to-End Architecture Flow` (1480×400). Neither is an app screen.
- D1 maps to `/#status`; D2 maps to `/#hub`. The other views have mobile frames only. On desktop they keep a centered content column beside the desktop navigation.
- The frames show populated states. Do not substitute mock values for missing live activity, unlocked Vault content, or shareable stats that the app deliberately omits.

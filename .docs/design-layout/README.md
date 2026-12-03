# Design layout spec (from `design/lifeos-rpg-screens.figcraft`)

Source is a zip holding `document.json` + `thumbnail.png`. Regenerate:
`unzip design/lifeos-rpg-screens.figcraft -d .tmp/fig && node .tools/extract-figcraft-layout/extract.js .tmp/fig/document.json .docs/design-layout`

## Files
- `tokens.generated.md`: every color and type style in the file, by usage count. Named tokens: [`../ui-design.md`](../ui-design.md) §1.
- `S1`..`S10`.generated.md: mobile frames, 390×844, fill `#FAF8F4`, stroke `#D6CFC2` 1.5px, radius 28, clip.
- `D1`, `D2`.generated.md: desktop frames, 1440×900.
- Each line: `type name @(x,y) W×H fill stroke radius clip "text" font style size/line-height`. x,y are relative to the parent node. Nested lines are children.

## Common values (read from the files)
- Screen side gutter 20px; cards 350 wide (390-40), `#FFFFFF` fill, `#E5DFD3` 1px stroke, radius 16.
- Pills/buttons: radius 12-16, `#F3EFE7` fill, `#E5DFD3` stroke.
- Fonts: Playfair Display Bold (titles, 17-22px), Inter 10-15px (body, controls), Liberation Mono 9-13px (kickers, metrics, tags).
- Source has absolute positions only (no auto-layout); convert to flex/grid by grouping children by row.
- Page 3 of the file (system/Octalysis/flow diagrams, 1480×560 and 1480×400) is not specced here.

# Update line references in the docs

`.docs/` cites code as `path/file.ts:12-20`, mostly in `game-design.md` and `ui-design.md`. Every edit above a cited line moves it.

1. Run this after the code is final and **before** you edit the docs by hand. A docs line with uncommitted edits is skipped.
   ```bash
   node .tools/keep-docs-in-step-with-code/update-line-references-in-docs.mjs
   ```
2. It rewrites the numbers it is sure of, then lists the citations whose own first or last line was edited, removed or never there. The list is printed once, so work through it now: open the code, correct the numbers, and check that the sentence is still true.

`--check` changes nothing and exits with 1 when a citation is out of date.

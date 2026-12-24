---
name: keep-docs-in-step-with-code
description: Jobs that keep .docs/ true after a code change, such as moving `file:line` citations to where the code is now. Use after you edited code that a file in .docs/ cites, and before you edit the docs by hand.
---

Open a job file only when you do that job.

| When | Job |
|---|---|
| You edited a code file that `.docs/` cites by line number | [`jobs/update-line-references-in-docs.md`](jobs/update-line-references-in-docs.md) |

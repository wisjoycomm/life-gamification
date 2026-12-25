#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.argv.includes('-h') || process.argv.includes('--help')) {
  console.log(`node update-line-references-in-docs.mjs [--check]

The files in .docs/ cite code as \`path/file.ts:12-20\` or [text](../path/file.ts#L12-L20). An edit to the code
moves those lines. This moves the numbers to where the same code is now. It takes each citation as right on the
day its line of the doc was last committed (git blame), so run it BEFORE you edit the docs by hand: a line with
uncommitted edits is skipped.

A citation whose own first or last line was edited or removed is not guessed: it is listed once for you to fix.
--check changes nothing and exits with 1 when a citation is out of date.`);
  process.exit(0);
}
const check = process.argv.includes('--check');
process.chdir(fileURLToPath(new URL('../..', import.meta.url)));
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 28 });

const movers = new Map();
/** Gives a function: line number at `commit` -> line number now, or undefined when that line was edited, removed or never there. */
function mover(commit, path) {
  const key = `${commit}:${path}`;
  if (!movers.has(key)) {
    const known = git('ls-tree', commit, '--', path) !== '';
    const length = known ? git('show', `${commit}:${path}`).split('\n').length : 0;
    const hunks = known ? [...git('diff', '--no-ext-diff', '--no-color', '-U0', commit, '--', path)
      .matchAll(/^@@ -(\d+)(?:,(\d+))? \+\d+(?:,(\d+))? @@/gm)].map(([, start, removed = 1, added = 1]) => [+start, +removed, +added]) : [];
    movers.set(key, (line) => {
      let shift = 0;
      for (const [start, removed, added] of hunks) {
        // When nothing was removed, the new text sits after line `start`.
        if (removed ? line < start : line <= start) break;
        if (line < start + removed) return undefined;
        shift += added - removed;
      }
      return line <= length ? line + shift : undefined;
    });
  }
  return movers.get(key);
}

const citation = /(?<=`)([\w./-]+\.\w+)(:)(\d+(?:-\d+)?(?:,\d+(?:-\d+)?)*)(?=`)|(?<=\]\()(\.{1,2}\/[\w./-]+)(#)(L\d+(?:-L\d+)?)(?=\))/g;
let moved = 0;
const unsure = [];
for (const doc of git('ls-files', '.docs/*.md').split('\n').filter(Boolean)) {
  const commits = [...git('blame', '--line-porcelain', '--', doc).matchAll(/^([0-9a-f]{40}) \d+ \d+/gm)].map((match) => match[1]);
  const before = readFileSync(doc, 'utf8');
  const after = before.split('\n').map((text, index) => {
    const commit = commits[index];
    if (!commit || /^0+$/.test(commit)) return text;
    return text.replace(citation, (all, path, colon, lines, link, hash, anchor) => {
      const file = path ?? posix.join(posix.dirname(doc), link);
      const move = mover(commit, file);
      let lost = false;
      const now = (lines ?? anchor).replace(/\d+/g, (line) => {
        const to = move(+line);
        lost ||= to === undefined;
        return to ?? line;
      });
      if (lost) unsure.push(`${doc}:${index + 1}  ${all}`);
      else if (now !== (lines ?? anchor)) moved += 1;
      return lost ? all : (path ?? link) + (colon ?? hash) + now;
    });
  }).join('\n');
  if (!check && after !== before) writeFileSync(doc, after);
}
if (moved) console.log(`${moved} citations ${check ? 'are out of date' : 'moved'}.`);
if (unsure.length) console.log(`${unsure.length} cite lines that were edited, removed or never there. Fix these by hand:\n${unsure.join('\n')}`);
if (check && (moved || unsure.length)) process.exitCode = 1;

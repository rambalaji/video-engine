/** Real renders of the samples with real speech. Needs the model: node speak/fetch-model.mjs */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { main } from '../cli.mjs';

const skip = process.env.RENDER_TESTS === '1' ? false : 'set RENDER_TESTS=1';
const sample = (name) => fileURLToPath(new URL(`../samples/${name}`, import.meta.url));
const dir = () => mkdtempSync(path.join(tmpdir(), 'sample-'));

for (const name of ['card', 'group', 'explain']) {
  test(`the ${name} sample renders`, { skip }, async () => {
    const manifest = await main(sample(name), dir());
    assert.equal(manifest.file, 'video.mp4');
    assert.equal(manifest.width, 1080);
    assert.equal(manifest.height, 1920);
  });
}

test('a headline too long for its box is refused', { skip }, async () => {
  const input = dir();
  cpSync(sample('card'), input, { recursive: true });
  const file = path.join(input, 'storyboard.json');
  const board = JSON.parse(readFileSync(file, 'utf8'));
  board.scenes[0].headline = 'word '.repeat(200);
  writeFileSync(file, JSON.stringify(board));
  await assert.rejects(main(input, dir()), { name: 'RenderError', message: /overflows/ });
});

const rowsCopy = (edit = () => {}) => {
  const input = dir();
  cpSync(sample('rows'), input, { recursive: true });
  const file = path.join(input, 'storyboard.json');
  const board = JSON.parse(readFileSync(file, 'utf8'));
  edit(board, input);
  writeFileSync(file, JSON.stringify(board));
  return input;
};

test('renders a corner logo and end card', { skip }, async () => {
  const manifest = await main(sample('rows'), dir());
  assert.equal(manifest.frames.at(-1), 'end');
});

test('renders a wide logo without stretching', { skip }, async () => {
  const input = rowsCopy((board, folder) => cpSync(new URL('fixtures/wide-logo.png', import.meta.url), path.join(folder, board.cards.logo)));
  const manifest = await main(input, dir());
  assert.equal(manifest.frames.at(-1), 'end');
});

test('refuses an end line that does not fit', { skip }, async () => {
  const input = rowsCopy((board) => { board.cards.endLine = 'word '.repeat(80); });
  await assert.rejects(main(input, dir()), { name: 'RenderError', message: /overflows/ });
});

test('renders the four steps and the end card', { skip }, async () => {
  const manifest = await main(sample('rows'), dir());
  assert.equal(manifest.frames.length, 5);
  assert.equal(manifest.frames.at(-1), 'end');
});

test('renders steps out of order', { skip }, async () => {
  const input = rowsCopy((board) => { board.scenes = [board.scenes[3], board.scenes[0]]; });
  const manifest = await main(input, dir());
  assert.equal(manifest.frames.length, 3);
});

test('fits a short tag made of wide letters', { skip }, async () => {
  const input = rowsCopy((board) => { board.example.tags[0] = 'MMMMMMMMM'; });
  const manifest = await main(input, dir());
  assert.equal(manifest.frames.length, 5);
});

const LONG = 'word '.repeat(40);
const TOO_LONG = {
  label: (example) => { example.groups[0].label = LONG; },
  count: (example) => { example.groups[1].count = LONG; },
  name: (example) => { example.groups[2].name = LONG; },
  amount: (example) => { example.groups[0].amount = LONG; },
  tag: (example) => { example.tags[1] = LONG; },
  badge: (example) => { example.badge = LONG; },
};

for (const [name, edit] of Object.entries(TOO_LONG)) {
  test(`refuses a ${name} that does not fit`, { skip }, async () => {
    const input = rowsCopy((board) => edit(board.example));
    await assert.rejects(main(input, dir()), { name: 'RenderError', message: new RegExp(`the ${name} text overflows`) });
  });
}

test('never runs a browser planted in the folder it is called from', { skip }, () => {
  // A copy of the real download folder's layout, with a script where the browser would be.
  const root = fileURLToPath(new URL('..', import.meta.url));
  const real = readdirSync(path.join(root, 'node_modules/.remotion'), { recursive: true, withFileTypes: true });
  const caller = dir();
  writeFileSync(path.join(caller, 'package.json'), '{}');
  const marker = path.join(caller, 'ran');
  for (const entry of real.filter((found) => ['VERSION', 'headless_shell', 'chrome-headless-shell'].includes(found.name) && found.isFile())) {
    const file = path.join(caller, path.relative(root, path.join(entry.parentPath, entry.name)));
    mkdirSync(path.dirname(file), { recursive: true });
    if (entry.name === 'VERSION') cpSync(path.join(entry.parentPath, entry.name), file);
    else writeFileSync(file, `#!/bin/sh\ntouch '${marker}'\nexit 1\n`, { mode: 0o755 });
  }
  cpSync(rowsCopy((board) => { board.scenes = [board.scenes[0]]; board.scenes[0].narration = ''; }), path.join(caller, 'in'), { recursive: true });

  const env = { ...process.env };
  delete env.BROWSER_EXECUTABLE;
  const run = spawnSync(process.execPath, [path.join(root, 'cli.mjs'), 'in', 'out'], { cwd: caller, env, encoding: 'utf8' });

  assert.equal(existsSync(marker), false, 'the planted program ran');
  assert.equal(run.status, 0, run.stderr);
  assert.ok(existsSync(path.join(caller, 'out', 'video.mp4')));
});

const explainCopy = (edit) => {
  const input = dir();
  cpSync(sample('explain'), input, { recursive: true });
  const file = path.join(input, 'storyboard.json');
  const board = JSON.parse(readFileSync(file, 'utf8'));
  edit(board);
  writeFileSync(file, JSON.stringify(board));
  return input;
};

test('the explain sample opens on the start card and closes on the end card', { skip }, async () => {
  const manifest = await main(sample('explain'), dir());
  assert.deepEqual([manifest.frames[0], manifest.frames.at(-1)], ['start', 'end']);
});

test('refuses document words that do not fit', { skip }, async () => {
  const input = explainCopy((board) => { board.document.fields[0].value = 'word '.repeat(40); });
  await assert.rejects(main(input, dir()), { name: 'RenderError', message: /overflows/ });
});

test('renders a receipt with no total', { skip }, async () => {
  const input = explainCopy((board) => { board.document.receipt = { title: board.document.receipt.title }; });
  const manifest = await main(input, dir());
  assert.equal(manifest.frames.at(-1), 'end');
});

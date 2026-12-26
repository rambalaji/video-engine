/** Real renders of the samples with real speech. Needs the model: node speak/fetch-model.mjs */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { main } from '../cli.mjs';

const skip = process.env.RENDER_TESTS === '1' ? false : 'set RENDER_TESTS=1';
const sample = (name) => fileURLToPath(new URL(`../samples/${name}`, import.meta.url));
const dir = () => mkdtempSync(path.join(tmpdir(), 'sample-'));

for (const name of ['card', 'group']) {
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

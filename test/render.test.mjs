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

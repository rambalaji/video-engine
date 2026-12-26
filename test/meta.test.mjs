import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { RenderError } from '../core/draft.mjs';
import { loadMeta } from '../core/meta.mjs';

const GOOD = { id: 'a-1', title: 'A title', description: '' };
const temp = () => mkdtempSync(join(tmpdir(), 'engine-meta-'));
const write = (text) => {
  const dir = temp();
  writeFileSync(join(dir, 'meta.json'), text);
  return dir;
};

test('good meta loads', async () => {
  assert.deepEqual(await loadMeta(write(JSON.stringify(GOOD))), GOOD);
});

for (const [name, text] of Object.entries({
  'an extra key': JSON.stringify({ ...GOOD, tags: [] }),
  'a missing title': JSON.stringify({ id: 'a-1', description: '' }),
  'an empty title': JSON.stringify({ ...GOOD, title: '' }),
  'a bad id': JSON.stringify({ ...GOOD, id: 'A/1' }),
  'a number for the description': JSON.stringify({ ...GOOD, description: 1 }),
  'a list': '[]',
  'a placeholder in the title': JSON.stringify({ ...GOOD, title: 'About {{name}}' }),
  'a placeholder in the description': JSON.stringify({ ...GOOD, description: '{{text}}' }),
  'broken JSON': '{',
})) {
  test(`rejects ${name}`, () => assert.rejects(loadMeta(write(text)), RenderError));
}

test('rejects a folder with no meta.json', () => assert.rejects(loadMeta(temp()), RenderError));

test('rejects a linked meta.json', async () => {
  const dir = temp();
  symlinkSync(join(write(JSON.stringify(GOOD)), 'meta.json'), join(dir, 'meta.json'));
  await assert.rejects(loadMeta(dir), RenderError);
});

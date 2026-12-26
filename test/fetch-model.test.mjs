import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { fetchModel } from '../speak/fetch-model.mjs';
import { PINS } from '../speak/kokoro.mjs';

const dir = () => mkdtempSync(path.join(tmpdir(), 'fetch-'));
const filesUnder = (root) => readdirSync(root, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => e.name);

test('a download that does not match its pin is not kept', async () => {
  const modelsDir = dir();
  await assert.rejects(fetchModel({ modelsDir, fetch: async () => new Response('wrong') }), { name: 'RenderError', message: /expected/ });
  assert.deepEqual(filesUnder(modelsDir), []);
});

test('a failed download is refused with its status', async () => {
  const modelsDir = dir();
  await assert.rejects(fetchModel({ modelsDir, fetch: async () => new Response('', { status: 404 }) }), { name: 'RenderError', message: /404/ });
  assert.deepEqual(filesUnder(modelsDir), []);
});

test('every pinned file is fetched at its revision and put where the synth reads it', async () => {
  const sha256 = createHash('sha256').update('weights').digest('hex');
  const blob = createHash('sha1').update('blob 2\0{}').digest('hex');
  const pins = { ...PINS, files: ['config.json', PINS.model.file], blobs: { 'config.json': blob }, model: { ...PINS.model, sha256 } };
  const modelsDir = dir();
  const urls = [];
  await fetchModel({
    modelsDir,
    pins,
    fetch: async (url) => {
      urls.push(url);
      return new Response(url.endsWith('config.json') ? '{}' : 'weights');
    },
  });
  const base = `https://huggingface.co/${PINS.id}/resolve/${PINS.revision}`;
  assert.deepEqual(urls, [`${base}/config.json`, `${base}/${PINS.model.file}`]);
  assert.equal(readFileSync(path.join(modelsDir, PINS.id, PINS.model.file), 'utf8'), 'weights');
  assert.equal(filesUnder(modelsDir).length, 2);
});

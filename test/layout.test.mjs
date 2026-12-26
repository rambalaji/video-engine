/** Where things land on screen, read from real stills. No speech model needed. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';

import { bundle } from '@remotion/bundler';
import { renderStill, selectComposition } from '@remotion/renderer';

import { buildScenePlan } from '../core/scene-plan.mjs';

const skip = process.env.RENDER_TESTS === '1' ? false : 'set RENDER_TESTS=1';
const at = (file) => fileURLToPath(new URL(file, import.meta.url));
const board = JSON.parse(readFileSync(at('../samples/rows/storyboard.json'), 'utf8'));

/** Rows of RGB(A) bytes from an 8-bit, non-interlaced PNG. */
function pixels(file) {
  const png = readFileSync(file);
  const width = png.readUInt32BE(16);
  const size = png[25] === 6 ? 4 : 3;
  const data = [];
  for (let at = 8; at < png.length; at += png.readUInt32BE(at) + 12) {
    if (png.toString('ascii', at + 4, at + 8) === 'IDAT') data.push(png.subarray(at + 8, at + 8 + png.readUInt32BE(at)));
  }
  const raw = inflateSync(Buffer.concat(data));
  const stride = width * size;
  const rows = [];
  for (let y = 0; y < raw.length / (stride + 1); y += 1) {
    const filter = raw[y * (stride + 1)];
    const row = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i += 1) {
      const left = i >= size ? row[i - size] : 0;
      const up = y ? rows[y - 1][i] : 0;
      const corner = y && i >= size ? rows[y - 1][i - size] : 0;
      const guess = left + up - corner;
      const paeth = [left, up, corner].reduce((best, next) => (Math.abs(guess - next) < Math.abs(guess - best) ? next : best));
      row[i] = (row[i] + [0, left, up, (left + up) >> 1, paeth][filter]) & 255;
    }
    rows.push(row);
  }
  return { size, rows };
}

async function stills(scenes, { logo } = {}) {
  const work = mkdtempSync(path.join(tmpdir(), 'layout-'));
  const publicDir = path.join(work, 'public');
  mkdirSync(path.join(publicDir, 'logo'), { recursive: true });
  cpSync(logo ?? at('../samples/rows/logo.png'), path.join(publicDir, 'logo', 'card.png'));
  const plan = buildScenePlan({ ...board, scenes: scenes.map((scene) => ({ ...scene, narration: undefined })) }, {});
  const serveUrl = await bundle({ entryPoint: at('../remotion/Root.jsx'), publicDir, outDir: path.join(work, 'bundle') });
  const options = { serveUrl, inputProps: { plan, mascot: null, audio: {} }, logLevel: 'error', browserExecutable: process.env.BROWSER_EXECUTABLE || null };
  const composition = await selectComposition({ ...options, id: 'video' });
  const draw = async (inputProps, frame, name) => {
    const output = path.join(work, `${name}.png`);
    await renderStill({ ...options, inputProps, composition: { ...composition, props: inputProps }, frame, output });
    return pixels(output);
  };
  const ends = plan.scenes.map((scene) => scene.startFrame + scene.frames - 1);
  return { plan, ends, draw, props: options.inputProps };
}

const tags = board.scenes[3];

test('the corner logo sits at the top right', { skip }, async () => {
  const { plan, ends, draw, props } = await stills([tags], { logo: at('fixtures/wide-logo.png') });
  const withLogo = await draw(props, ends[0], 'with');
  const without = await draw({ ...props, plan: { ...plan, cards: undefined } }, ends[0], 'without');
  const columns = [];
  for (let y = 150; y < 238; y += 1) {
    for (let x = 0; x < 1080; x += 1) {
      const from = x * withLogo.size;
      if ([0, 1, 2].some((i) => Math.abs(withLogo.rows[y][from + i] - without.rows[y][from + i]) > 8)) columns.push(x);
    }
  }
  assert.ok(columns.length > 0, 'no logo drawn');
  assert.ok(Math.min(...columns) >= 540, `logo starts at x=${Math.min(...columns)}`);
  assert.ok(Math.max(...columns) >= 980 && Math.max(...columns) < 992, `logo ends at x=${Math.max(...columns)}`);
});

test('the rows stay put whatever the text above them', { skip }, async () => {
  const short = { ...tags, headline: 'Name it', body: '' };
  const long = { ...tags, headline: 'Name the day', body: 'An idea, not built.' };
  const { ends, draw, props } = await stills([short, long]);
  // The rows box: above the 420 padding, wordmark, caption and gaps.
  const [first, second] = [await draw(props, ends[0], 'short'), await draw(props, ends[1], 'long')];
  assert.ok(Buffer.concat(first.rows.slice(560, 1256)).equals(Buffer.concat(second.rows.slice(560, 1256))), 'the rows moved');
});

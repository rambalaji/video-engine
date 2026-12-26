import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

import { buildScenePlan } from '../core/scene-plan.mjs';
import { render } from '../remotion/index.mjs';

const ENGINE = fileURLToPath(new URL('..', import.meta.url));
const SIZE = 200;
const LAYERS = ['body', 'eyelids', 'mouth-1', 'mouth-2', 'mouth-3'];
const BRAND = {
  wordmark: 'Acme',
  chip_text: 'Example figures',
  tokens_version: 'tokens-1',
  tokens: {
    canvas: '#0B1220', textPrimary: '#FFFFFF', textSecondary: '#B8C2D6', accentGreen: '#3DDC97',
    accentBlue: '#4DA3FF', accentYellow: '#FFD166', ambientGreen: 'rgba(61,220,151,0.18)',
    ambientBlue: 'rgba(77,163,255,0.18)', radiusFull: '999px',
  },
};

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let i = 0; i < 8; i += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const out = Buffer.alloc(data.length + 12);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4);
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, data.length + 8)), data.length + 8);
  return out;
}

/** A transparent RGBA canvas with one solid square. */
function png(inset) {
  const rows = Buffer.alloc(SIZE * (1 + SIZE * 4));
  for (let y = inset; y < SIZE - inset; y += 1) {
    for (let x = inset; x < SIZE - inset; x += 1) rows.set([200, 120, 40, 255], y * (1 + SIZE * 4) + 1 + x * 4);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(SIZE, 0);
  header.writeUInt32BE(SIZE, 4);
  header.set([8, 6, 0, 0, 0], 8);
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([signature, chunk('IHDR', header), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}

const temp = () => mkdtempSync(join(tmpdir(), 'engine-cli-'));

/** A folder holding brand.json and the mascot files, as the card job lays them out. */
function inputs(draft, { omit, layers } = {}) {
  const dir = temp();
  const manifest = {
    layers: layers ?? Object.fromEntries(LAYERS.map((name) => [name, `${name}.png`])),
    motion: { bob_pixels: 10, bob_seconds: 2, tilt_degrees: 3, squash: 0.03 },
    blink: { every_seconds: 3, seconds: 0.15 },
  };
  writeFileSync(join(dir, 'mascot.json'), JSON.stringify(manifest));
  LAYERS.forEach((name, at) => name === omit || writeFileSync(join(dir, `${name}.png`), png(20 + at * 10)));
  writeFileSync(join(dir, 'brand.json'), JSON.stringify(BRAND));
  writeFileSync(join(dir, 'draft.json'), JSON.stringify(draft));
  return dir;
}

function run(script, dir, out) {
  const args = [join(ENGINE, script), join(dir, 'draft.json'), out, '--brand', join(dir, 'brand.json')];
  return spawnSync(process.execPath, args, { encoding: 'utf8' });
}

const frame = (role, extra = {}) => ({ role, headline: `${role} headline`, body: `${role} body`, ...extra });
const card = (frames = [frame('hook'), frame('close')]) => ({ illustrative_chip: true, figures: [], sentences: [], frames });
const brandSha = (dir) => createHash('sha256').update(readFileSync(join(dir, 'brand.json'))).digest('hex');
const pngSize = (file) => {
  const bytes = readFileSync(file);
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
};

function sine(file, seconds, rate = 24000) {
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', `sine=frequency=440:duration=${seconds}:sample_rate=${rate}`, '-ac', '1', file]);
}

test('frames mode prints a manifest and writes one full-size still per frame', () => {
  const dir = inputs(card());
  const out = temp();
  const done = run('render-frames.mjs', dir, out);
  assert.equal(done.status, 0, done.stderr);
  const manifest = JSON.parse(done.stdout);
  assert.deepEqual(Object.keys(manifest).sort(), ['brand_sha256', 'frames', 'preset', 'template_version', 'tokens_version']);
  assert.equal(manifest.brand_sha256, brandSha(dir));
  assert.equal(manifest.tokens_version, 'tokens-1');
  assert.equal(manifest.preset, 'reel');
  assert.deepEqual(manifest.frames, [
    { file: 'frame-1-hook.png', role: 'hook', width: 1080, height: 1920 },
    { file: 'frame-2-close.png', role: 'close', width: 1080, height: 1920 },
  ]);
  for (const { file } of manifest.frames) assert.deepEqual(pngSize(join(out, file)), [1080, 1920]);
});

test('the group diagram renders', () => {
  const dir = inputs({
    ...card([frame('hook'), frame('ache'), frame('reveal'), frame('close', { body: '' })]),
    diagram: 'group',
    sentences: [{ kind: 'capability', claim_id: 'recurring_grouping', text: 'where we can match' }],
  });
  const out = temp();
  const done = run('render-frames.mjs', dir, out);
  assert.equal(done.status, 0, done.stderr);
  assert.equal(JSON.parse(done.stdout).frames.length, 4);
});

test('reel mode writes a video with audible speech and a matching manifest', async () => {
  const dir = inputs(card());
  const out = temp();
  const wav = join(temp(), 'line-0.wav');
  sine(wav, 1);
  const plan = buildScenePlan(card([frame('hook', { narration: 'Hello there.' }), frame('close')]), BRAND, {
    0: { seconds: 1, levels: Array.from({ length: 30 }, (_, i) => i % 4) },
  });
  const manifest = await render(plan, { mascotDir: dir, audio: { 0: { file: wav } } }, out, 'reel');
  assert.deepEqual(Object.keys(manifest).sort(), [
    'duration_seconds', 'file', 'fps', 'frames', 'height', 'preset', 'sha256', 'template_version', 'width',
  ]);
  const video = join(out, 'reel.mp4');
  assert.equal(manifest.file, 'reel.mp4');
  assert.equal(manifest.sha256, createHash('sha256').update(readFileSync(video)).digest('hex'));
  assert.equal(manifest.duration_seconds, (30 + 12 + 90) / 30);
  assert.deepEqual(manifest.frames, ['hook', 'close']);
  const streams = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,width,height,pix_fmt', '-of', 'csv=p=0', video], { encoding: 'utf8' });
  assert.match(streams, /h264,1080,1920,yuv420p/);
  assert.match(streams, /aac/);
  const volume = spawnSync('ffmpeg', ['-i', video, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  assert.ok(Number(/max_volume: (-?[\d.]+) dB/.exec(volume)[1]) > -40, volume);
});

function assertRefused(dir, pattern) {
  for (const script of ['render-frames.mjs', 'render-reel.mjs']) {
    const out = temp();
    const done = run(script, dir, out);
    assert.equal(done.status, 2, done.stderr);
    assert.equal(done.stdout, '');
    assert.match(done.stderr, pattern);
    assert.equal(existsSync(join(out, 'reel.mp4')), false);
  }
}

test('a missing mascot file is refused', () => {
  assertRefused(inputs(card(), { omit: 'mouth-2' }), /mouth-2\.png/);
});

test('a mascot without a required layer is refused', () => {
  assertRefused(inputs(card(), { layers: { body: 'body.png' } }), /eyelids/);
});

test('text that overflows its box is refused', () => {
  assertRefused(inputs(card([frame('hook', { headline: 'far too many words '.repeat(60) }), frame('close')])), /overflows/);
});

test('a bad command line exits 2', () => {
  const done = spawnSync(process.execPath, [join(ENGINE, 'render-reel.mjs')], { encoding: 'utf8' });
  assert.equal(done.status, 2);
  assert.match(done.stderr, /usage/);
});

test('the group diagram leaves room for a headline and body at the claims-pack limits', () => {
  const full = (role) => frame(role, {
    headline: 'Recurring subscriptions quietly renew without warning',
    body: role === 'close' ? '' : 'Streaming, cloud storage, gym memberships and software plans',
  });
  const dir = inputs({
    ...card(['hook', 'ache', 'reveal', 'close'].map(full)),
    diagram: 'group',
    sentences: [{ kind: 'capability', claim_id: 'recurring_grouping', text: 'where we can match' }],
  });
  const done = run('render-frames.mjs', dir, temp());
  assert.equal(done.status, 0, done.stderr);
});

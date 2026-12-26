import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';

import { main } from '../cli.mjs';
import { RenderError } from '../core/draft.mjs';
import { buildScenePlan } from '../core/scene-plan.mjs';
import { render } from '../remotion/index.mjs';

const CLI = fileURLToPath(new URL('../cli.mjs', import.meta.url));
const SIZE = 200;
const LAYERS = ['body', 'eyelids', 'mouth-1', 'mouth-2', 'mouth-3'];
const TOKENS = {
  canvas: '#0B1220', textPrimary: '#FFFFFF', textSecondary: '#B8C2D6', accentGreen: '#3DDC97',
  accentBlue: '#4DA3FF', accentYellow: '#FFD166', ambientGreen: 'rgba(61,220,151,0.18)',
  ambientBlue: 'rgba(77,163,255,0.18)', radiusFull: '999px',
};
const META = { id: 'a-1', title: 'A title', description: 'Words about it.' };

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(data.length + 12);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), data.length + 8);
  return out;
}

// A transparent square with a solid square inside it, `inset` pixels from each edge.
function png(inset) {
  const row = 1 + SIZE * 4;
  const raw = Buffer.alloc(row * SIZE);
  for (let y = inset; y < SIZE - inset; y += 1) {
    for (let x = inset; x < SIZE - inset; x += 1) raw.set([200, 120, 40, 255], y * row + 1 + x * 4);
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(SIZE, 0);
  head.writeUInt32BE(SIZE, 4);
  head.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head),
    chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]);
}

const temp = () => mkdtempSync(join(tmpdir(), 'engine-cli-'));
const scene = (role, over = {}) => ({ type: 'card', role, headline: `The ${role} line`, body: 'A few more words.', narration: '', ...over });
const story = (scenes, over = {}) => ({
  version: 1,
  theme: { wordmark: 'Acme', voice: { name: 'af_heart', pitch: 1 }, tokens: TOKENS },
  chip: 'Example figures',
  scenes,
  ...over,
});

function mascotFolder(dir, layers = LAYERS) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'mascot.json'), JSON.stringify({
    layers: Object.fromEntries(layers.map((name) => [name, `${name}.png`])),
    motion: { bob_pixels: 10, bob_seconds: 2, tilt_degrees: 3, squash: 0.03 },
    blink: { every_seconds: 3, seconds: 0.15 },
  }));
  layers.forEach((name, at) => writeFileSync(join(dir, `${name}.png`), png(20 + at * 10)));
  return dir;
}

function folder(board) {
  const dir = temp();
  writeFileSync(join(dir, 'storyboard.json'), JSON.stringify(board));
  writeFileSync(join(dir, 'meta.json'), JSON.stringify(META));
  if (board.mascot) mascotFolder(join(dir, board.mascot));
  return dir;
}

const run = (...args) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });

async function refused(dir, pattern, out = temp()) {
  await assert.rejects(main(dir, out), (error) => error instanceof RenderError && pattern.test(error.message));
  assert.deepEqual(readdirSync(out), []);
}

const probe = (video) => execFileSync('ffprobe', ['-v', 'error', '-show_entries',
  'stream=codec_name,width,height,pix_fmt', '-of', 'csv=p=0', video], { encoding: 'utf8' });

test('a storyboard folder with no mascot becomes video.mp4 and meta.json', () => {
  const out = temp();
  const done = run(folder(story([scene('hook'), scene('close', { body: '' })])), out);
  assert.equal(done.status, 0, done.stderr);
  const manifest = JSON.parse(done.stdout);
  assert.deepEqual(Object.keys(manifest).sort(),
    ['duration_seconds', 'file', 'fps', 'frames', 'height', 'preset', 'sha256', 'template_version', 'width']);
  assert.deepEqual(readdirSync(out).sort(), ['meta.json', 'video.mp4']);
  assert.deepEqual(JSON.parse(readFileSync(join(out, 'meta.json'), 'utf8')), META);
  assert.equal(manifest.sha256, createHash('sha256').update(readFileSync(join(out, 'video.mp4'))).digest('hex'));
  assert.equal(manifest.duration_seconds, 6);
  assert.match(probe(join(out, 'video.mp4')), /h264,1080,1920,yuv420p/);
});

test('a group storyboard with a mascot renders', async () => {
  const headline = 'Several small files arrive in one shared folder without warning';
  const body = 'Letters, forms, lists, notes and other papers from the whole week';
  const scenes = [
    scene('hook', { type: 'group', headline, body }), scene('ache', { type: 'group' }),
    scene('reveal', { type: 'group' }), scene('close', { type: 'group', body: '' }),
  ];
  const manifest = await main(folder(story(scenes, { mascot: 'mascot' })), temp());
  assert.deepEqual(manifest.frames, ['hook', 'ache', 'reveal', 'close']);
  assert.equal(manifest.file, 'video.mp4');
});

test('narration audio is heard in the video', async () => {
  const mascotDir = mascotFolder(temp());
  const wav = join(temp(), 'line.wav');
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1:sample_rate=24000', '-ac', '1', wav]);
  const board = story([scene('hook', { narration: 'Hello there.' }), scene('close')]);
  const plan = buildScenePlan(board, { 0: { seconds: 1, levels: Array.from({ length: 30 }, (_, i) => i % 4) } });
  const out = temp();
  const manifest = await render(plan, { mascotDir, audio: { 0: { file: wav } } }, out);
  const video = join(out, 'video.mp4');
  assert.equal(manifest.duration_seconds, (30 + 12 + 90) / 30);
  assert.match(probe(video), /aac/);
  const volume = spawnSync('ffmpeg', ['-i', video, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  assert.ok(Number(/max_volume: (-?[\d.]+) dB/.exec(volume)[1]) > -40, volume);
});

test('a failed build removes output left by an earlier one', async () => {
  const out = temp();
  writeFileSync(join(out, 'video.mp4'), 'old');
  writeFileSync(join(out, 'meta.json'), 'old');
  const board = story([scene('hook', { narration: 'Hi.' })]);
  board.theme.voice = { name: 'nobody', pitch: 1 };
  await refused(folder(board), /unknown voice/, out);
});

test('a linked mascot layer is rejected', async () => {
  const dir = folder(story([scene('hook')], { mascot: 'mascot' }));
  const layer = join(dir, 'mascot', 'body.png');
  rmSync(layer);
  symlinkSync(join(dir, 'mascot', 'eyelids.png'), layer);
  await refused(dir, /body\.png/);
});

test('a linked mascot folder is rejected', async () => {
  const dir = folder(story([scene('hook')]));
  writeFileSync(join(dir, 'storyboard.json'), JSON.stringify(story([scene('hook')], { mascot: 'mascot' })));
  symlinkSync(mascotFolder(temp()), join(dir, 'mascot'));
  await refused(dir, /mascot/);
});

test('a missing mascot layer is named', async () => {
  const dir = folder(story([scene('hook')], { mascot: 'mascot' }));
  rmSync(join(dir, 'mascot', 'mouth-2.png'));
  await refused(dir, /mouth-2\.png/);
});

test('text that overflows its box is refused', async () => {
  await refused(folder(story([scene('hook', { headline: 'far too many words '.repeat(60) })])), /overflows/);
});

test('a chip too long for its line is refused', async () => {
  await refused(folder(story([scene('hook')], { chip: 'far too many words '.repeat(8) })), /chip text overflows/);
});

test('a wordmark too long for its line is refused', async () => {
  const board = story([scene('hook')]);
  board.theme.wordmark = 'far too many words '.repeat(8);
  await refused(folder(board), /wordmark text overflows/);
});

test('a missing folder is refused', async () => {
  await refused(join(temp(), 'nowhere'), /json/);
});

test('the input folder cannot also be the output folder', async () => {
  const dir = folder(story([scene('hook')]));
  await assert.rejects(main(dir, dir), RenderError);
  assert.deepEqual(readdirSync(dir).sort(), ['meta.json', 'storyboard.json']);
});

test('bad input exits 2 with nothing on stdout', () => {
  const done = run(temp(), temp());
  assert.equal(done.status, 2, done.stderr);
  assert.equal(done.stdout, '');
});

test('a bad command line exits 2 and shows the usage', () => {
  const done = run('only-one');
  assert.equal(done.status, 2);
  assert.match(done.stderr, /usage/);
});

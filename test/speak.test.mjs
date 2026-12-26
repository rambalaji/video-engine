import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { RenderError } from '../core/draft.mjs';
import { speak } from '../speak/index.mjs';
import { createKokoroSynth, PINS, refuseTruncation } from '../speak/kokoro.mjs';

const RATE = 24000;
const VOICE = { name: 'af_heart', pitch: 0 };
const LINES = [{ index: 2, text: 'Hello there.' }];
const dir = () => mkdtempSync(path.join(tmpdir(), 'speak-'));
const tone = (seconds, amplitude) => Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => amplitude * Math.sin(i / 8));
const synthOf = (samples, calls = []) => async (text, options) => {
  calls.push({ text, ...options });
  return { samples, rate: RATE };
};

test('writes a WAV per line with its length and one mouth level per video frame', async () => {
  const samples = new Float32Array(RATE * 1.5);
  samples.set(tone(0.5, 0.8), RATE);
  const out = dir();
  const audio = await speak(LINES, VOICE, out, synthOf(samples));
  const line = audio[2];
  assert.equal(line.file, path.join(out, 'line-2.wav'));
  assert.equal(line.seconds, 1.5);
  assert.equal(line.levels.length, 45);
  assert.deepEqual([...new Set(line.levels.slice(0, 30))], [0]);
  assert.deepEqual([...new Set(line.levels.slice(30))], [3]);
  const wav = readFileSync(line.file);
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
  assert.equal(wav.readUInt32LE(24), RATE);
  assert.equal(wav.length, 44 + samples.length * 2);
});

test('pitch moves by semitones and keeps the tempo', async () => {
  const calls = [];
  const audio = await speak(LINES, { name: 'af_heart', pitch: 6 }, dir(), synthOf(tone(2, 0.5), calls));
  assert.ok(Math.abs(calls[0].speed - 2 ** -0.5) < 1e-9);
  assert.equal(calls[0].voice, 'af_heart');
  // the fake ignores speed, so only the resampling shows: shorter by 2^(6/12)
  assert.ok(Math.abs(audio[2].seconds - 2 / Math.SQRT2) < 0.001);
});

test('empty or silent speech fails', async () => {
  for (const samples of [new Float32Array(0), new Float32Array(RATE)]) {
    await assert.rejects(speak(LINES, VOICE, dir(), synthOf(samples)), RenderError);
  }
});

test('a missing or unpinned voice fails before any speech', async () => {
  const calls = [];
  for (const voice of [undefined, null, {}, { name: 'nobody', pitch: 0 }]) {
    await assert.rejects(speak(LINES, voice, dir(), synthOf(tone(1, 0.5), calls)), RenderError);
  }
  assert.equal(calls.length, 0);
});

test('a changed or missing model or voice file is refused', async () => {
  const modelsDir = dir();
  const voicesDir = dir();
  const synth = (pins) => createKokoroSynth({ modelsDir, voicesDir, pins })('hi', { voice: 'af_heart', speed: 1 });
  await assert.rejects(synth(), { name: 'RenderError', message: /cannot read .*model_quantized/ });
  const model = path.join(modelsDir, PINS.id, PINS.model.file);
  mkdirSync(path.dirname(model), { recursive: true });
  writeFileSync(model, 'not the model');
  await assert.rejects(synth(), { name: 'RenderError', message: /model_quantized.*sha256/ });
  const matching = { ...PINS, model: { ...PINS.model, sha256: createHash('sha256').update('not the model').digest('hex') } };
  writeFileSync(path.join(voicesDir, 'af_heart.bin'), 'not the voice');
  await assert.rejects(synth(matching), { name: 'RenderError', message: /af_heart.*sha256/ });
});

test('every other model file is verified, and an unpinned one is refused', async () => {
  const modelsDir = dir();
  const root = path.join(modelsDir, PINS.id);
  mkdirSync(path.join(root, 'onnx'), { recursive: true });
  writeFileSync(path.join(root, PINS.model.file), 'not the model');
  writeFileSync(path.join(root, 'config.json'), '{}');
  const sha256 = createHash('sha256').update('not the model').digest('hex');
  const voicesDir = dir();
  writeFileSync(path.join(voicesDir, 'af_heart.bin'), 'not the model');
  const pins = { ...PINS, files: [PINS.model.file, 'config.json'], model: { ...PINS.model, sha256 }, voices: { af_heart: sha256 } };
  const synth = (over) => createKokoroSynth({ modelsDir, voicesDir, pins: { ...pins, ...over } })('hi', { voice: 'af_heart', speed: 1 });
  await assert.rejects(synth(), { name: 'RenderError', message: /config\.json: git blob/ });
  await assert.rejects(synth({ blobs: {} }), { name: 'RenderError', message: /config\.json is not pinned/ });
});

test('the pins name a full revision and full checksums', () => {
  assert.match(PINS.revision, /^[0-9a-f]{40}$/);
  const shas = [PINS.model.sha256, ...Object.values(PINS.voices)];
  assert.equal(shas.length, 4);
  for (const sha of shas) assert.match(sha, /^[0-9a-f]{64}$/);
  for (const file of PINS.files.filter((name) => name !== PINS.model.file)) {
    assert.match(PINS.blobs[file], /^[0-9a-f]{40}$/, file);
  }
});

test('a file in the library cache is never loaded in place of a verified one', async () => {
  const { env, AutoConfig } = await import('@huggingface/transformers');
  env.cacheDir = dir();
  const modelsDir = dir();
  const voicesDir = dir();
  const put = (root, name, text) => {
    const file = path.join(root, PINS.id, name);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, text);
  };
  const local = '{"model_type":"style_text_to_speech_2"}';
  put(modelsDir, PINS.model.file, 'not the model');
  put(modelsDir, 'config.json', local);
  put(env.cacheDir, 'config.json', '{"model_type":"planted"}');
  writeFileSync(path.join(voicesDir, 'af_heart.bin'), 'not the model');
  const sha256 = createHash('sha256').update('not the model').digest('hex');
  const blob = createHash('sha1').update(`blob ${local.length}\0`).update(local).digest('hex');
  const pins = { ...PINS, files: [PINS.model.file, 'config.json'], blobs: { 'config.json': blob }, model: { ...PINS.model, sha256 }, voices: { af_heart: sha256 } };
  // the fake model cannot load; by then the synth has set the library up
  await assert.rejects(createKokoroSynth({ modelsDir, voicesDir, pins })('hi', { voice: 'af_heart', speed: 1 }));
  assert.equal((await AutoConfig.from_pretrained(PINS.id)).model_type, 'style_text_to_speech_2');
});

const fakeTts = (tokens, seen = []) => ({
  tokenizer: (text, options) => {
    seen.push(options);
    return { input_ids: { dims: [1, tokens] } };
  },
});

test('narration too long for the model is refused instead of being cut short', () => {
  const seen = [];
  const tts = refuseTruncation(fakeTts(512, seen));
  assert.throws(() => tts.tokenizer('long', { truncation: true }),
    (error) => error instanceof RenderError && /too long/.test(error.message));
  assert.deepEqual(seen, [{ truncation: false }]);
});

test('narration at the model limit is kept', () => {
  const tts = refuseTruncation(fakeTts(511));
  assert.deepEqual(tts.tokenizer('long', { truncation: true }).input_ids.dims, [1, 511]);
});

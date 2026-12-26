import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { loadInputs, RenderError, spokenLines } from '../core/draft.mjs';
import { buildScenePlan } from '../core/scene-plan.mjs';

const BRAND = { wordmark: 'Acme', chip_text: 'Example', tokens: { canvas: '#000000' } };
const NARRATION = 'First you list the charges, then you look at which ones repeat every single month.';

function frame(role, extra = {}) {
  return { role, headline: `${role} headline`, body: `${role} body`, ...extra };
}

function draft(extra = {}) {
  return { illustrative_chip: false, figures: [], sentences: [], frames: [frame('hook'), frame('close')], ...extra };
}

function group(extra = {}) {
  return draft({
    diagram: 'group',
    sentences: [{ kind: 'capability', claim_id: 'recurring_grouping', text: 'where we can match' }],
    frames: [frame('hook'), frame('ache'), frame('reveal'), frame('close', { body: '' })],
    ...extra,
  });
}

const audioFor = (seconds, levels = [1, 2, 3]) => ({ seconds, levels });

test('a narrated scene is timed by its audio and an unnarrated one is 90 frames', () => {
  const d = draft({ frames: [frame('hook', { narration: 'Hello there.' }), frame('close')] });
  const { scenes, fps, width, height } = buildScenePlan(d, BRAND, { 0: audioFor(2.01) });
  assert.deepEqual([fps, width, height], [30, 1080, 1920]);
  assert.equal(scenes[0].frames, Math.ceil(2.01 * 30) + 12);
  assert.equal(scenes[1].frames, 90);
  assert.deepEqual(scenes.map((s) => s.startFrame), [0, scenes[0].frames]);
  assert.deepEqual(scenes.map((s) => s.type), ['card', 'card']);
});

test('mouth has one level per scene frame, closed after the audio', () => {
  const d = draft({ frames: [frame('hook', { narration: 'Hi.' }), frame('close')] });
  const [hook, close] = buildScenePlan(d, BRAND, { 0: audioFor(0.1) }).scenes;
  assert.equal(hook.mouth.length, hook.frames);
  assert.deepEqual(hook.mouth.slice(0, 5), [1, 2, 3, 0, 0]);
  assert.deepEqual(close.mouth, new Array(90).fill(0));
});

test('captions are pages of at most 42 characters that rebuild the narration inside the audio', () => {
  const d = draft({ frames: [frame('hook', { narration: NARRATION }), frame('close')] });
  const { captions } = buildScenePlan(d, BRAND, { 0: audioFor(5) }).scenes[0];
  assert.ok(captions.length > 1);
  assert.ok(captions.every((c) => c.text.length <= 42 && c.frames > 0));
  assert.equal(captions.map((c) => c.text).join(' '), NARRATION);
  let at = 0;
  for (const caption of captions) {
    assert.equal(caption.startFrame, at);
    at += caption.frames;
  }
  assert.equal(at, 150);
});

test('a figure placeholder is replaced by its value in headline, body, narration and captions', () => {
  const d = draft({
    figures: [{ placeholder: 'avg_sub', claim_id: 'x', value: '$12' }],
    frames: [frame('hook', { headline: 'About {{fig:avg_sub}}', body: '{{fig:avg_sub}} each', narration: 'It is {{fig:avg_sub}}.' }), frame('close')],
  });
  assert.deepEqual(spokenLines(d), [{ index: 0, text: 'It is $12.' }]);
  const scene = buildScenePlan(d, BRAND, { 0: audioFor(1) }).scenes[0];
  assert.equal(scene.headline, 'About $12');
  assert.equal(scene.body, '$12 each');
  assert.deepEqual(scene.captions.map((c) => c.text), ['It is $12.']);
});

test('an unknown figure or a stray brace is refused', () => {
  for (const headline of ['{{fig:nope}}', '{{ broken']) {
    const d = draft({ frames: [frame('hook', { headline }), frame('close')] });
    assert.throws(() => buildScenePlan(d, BRAND, {}), RenderError);
  }
});

test('a narrated line with no audio, or empty audio, is refused', () => {
  const d = draft({ frames: [frame('hook', { narration: 'Hello.' }), frame('close')] });
  assert.throws(() => buildScenePlan(d, BRAND, {}), RenderError);
  assert.throws(() => buildScenePlan(d, BRAND, { 0: audioFor(0) }), RenderError);
});

test('a group diagram gives group scenes and shows the chip', () => {
  const plan = buildScenePlan(group(), BRAND, {});
  assert.deepEqual(plan.scenes.map((s) => [s.type, s.role]), [['group', 'hook'], ['group', 'ache'], ['group', 'reveal'], ['group', 'close']]);
  assert.equal(plan.chip, 'Example');
});

test('a group diagram without its capability sentence, roles or empty close is refused', () => {
  assert.throws(() => buildScenePlan(group({ sentences: [] }), BRAND, {}), /recurring_grouping/);
  assert.throws(() => buildScenePlan(group({ frames: [frame('hook'), frame('close', { body: '' })] }), BRAND, {}), RenderError);
  const filled = [frame('hook'), frame('ache'), frame('reveal'), frame('close')];
  assert.throws(() => buildScenePlan(group({ frames: filled }), BRAND, {}), RenderError);
  assert.throws(() => buildScenePlan(group({ diagram: 'other' }), BRAND, {}), RenderError);
});

test('the chip follows illustrative_chip and the theme carries the brand', () => {
  const plan = buildScenePlan(draft(), BRAND, {});
  assert.equal(plan.chip, null);
  assert.deepEqual(plan.theme, { wordmark: 'Acme', tokens: BRAND.tokens });
  assert.equal(buildScenePlan(draft({ illustrative_chip: true }), BRAND, {}).chip, 'Example');
});

test('a video over 90 seconds is refused', () => {
  const d = draft({ frames: [frame('hook', { narration: 'Hello.' }), frame('close')] });
  assert.throws(() => buildScenePlan(d, BRAND, { 0: audioFor(88) }), /90/);
});

test('a draft that is not a social draft with drawable frames is refused', () => {
  for (const bad of [null, draft({ kind: 'blog' }), draft({ frames: [] }), draft({ frames: [frame('nope')] }),
    draft({ frames: [frame('hook', { headline: '' })] })]) {
    assert.throws(() => buildScenePlan(bad, BRAND, {}), RenderError);
  }
});

test('loadInputs reads both files and hashes the brand bytes', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'engine-'));
  const brandText = JSON.stringify(BRAND);
  writeFileSync(join(dir, 'draft.json'), JSON.stringify(draft()));
  writeFileSync(join(dir, 'brand.json'), brandText);
  const loaded = await loadInputs(join(dir, 'draft.json'), join(dir, 'brand.json'));
  assert.deepEqual(loaded.brand, BRAND);
  assert.equal(loaded.draft.frames.length, 2);
  assert.equal(loaded.brandSha256, createHash('sha256').update(brandText).digest('hex'));
  await assert.rejects(loadInputs(join(dir, 'missing.json'), join(dir, 'brand.json')), RenderError);
});

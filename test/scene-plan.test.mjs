import { test } from 'node:test';
import assert from 'node:assert/strict';

import { RenderError } from '../core/draft.mjs';
import { buildScenePlan } from '../core/scene-plan.mjs';

const NARRATION = 'First you list the charges, then you look at which ones repeat every single month.';
const THEME = { wordmark: 'Acme', voice: { name: 'af_heart', pitch: 1 }, tokens: { canvas: '#000000' } };

const scene = (over = {}) => ({ type: 'card', role: 'hook', headline: 'A headline', body: '', narration: '', ...over });
const board = (scenes, over = {}) => ({ version: 1, theme: THEME, scenes, ...over });
const spoken = (seconds, levels = []) => ({ seconds, levels });

test('a narrated scene is timed by its audio and an unnarrated one lasts three seconds', () => {
  const plan = buildScenePlan(board([scene({ narration: 'Hello there.' }), scene({ role: 'close' })]), { 0: spoken(2.01) });
  assert.deepEqual([plan.fps, plan.width, plan.height], [30, 1080, 1920]);
  assert.deepEqual(plan.scenes.map((s) => [s.startFrame, s.frames]), [[0, 73], [73, 90]]);
});

test('each scene keeps its own type', () => {
  const plan = buildScenePlan(board([scene(), scene({ type: 'group', role: 'reveal' })]), {});
  assert.deepEqual(plan.scenes.map((s) => s.type), ['card', 'group']);
});

test('the mouth takes one level per frame and then closes', () => {
  const plan = buildScenePlan(board([scene({ narration: 'Hi.' }), scene()]), { 0: spoken(0.1, [1, 2, 3]) });
  assert.deepEqual(plan.scenes[0].mouth.slice(0, 5), [1, 2, 3, 0, 0]);
  assert.equal(plan.scenes[0].mouth.length, plan.scenes[0].frames);
  assert.deepEqual(plan.scenes[1].mouth, new Array(90).fill(0));
});

test('long narration is split into short captions that cover it in order', () => {
  const { captions } = buildScenePlan(board([scene({ narration: NARRATION })]), { 0: spoken(5) }).scenes[0];
  assert.ok(captions.length > 1);
  assert.ok(captions.every((c) => c.text.length <= 42));
  assert.equal(captions.map((c) => c.text).join(' '), NARRATION);
  captions.slice(1).forEach((c, i) => assert.equal(c.startFrame, captions[i].startFrame + captions[i].frames));
  assert.equal(captions.reduce((sum, c) => sum + c.frames, 0), 150);
});

test('a narrated line with no audio is refused', () => {
  const story = board([scene({ narration: 'Hi.' })]);
  assert.throws(() => buildScenePlan(story, {}), RenderError);
  assert.throws(() => buildScenePlan(story, { 0: spoken(0) }), RenderError);
});

test('the wordmark, tokens and chip come from the storyboard', () => {
  const plan = buildScenePlan(board([scene()], { chip: 'Example figures' }), {});
  assert.deepEqual(plan.theme, { wordmark: 'Acme', tokens: THEME.tokens });
  assert.equal(plan.chip, 'Example figures');
  assert.equal(buildScenePlan(board([scene()]), {}).chip, null);
});

test('a video over 90 seconds is refused', () => {
  assert.throws(() => buildScenePlan(board([scene({ narration: 'Hi.' })]), { 0: spoken(91) }), /90/);
});

const CARDS = { logo: 'logo.png', endLine: 'See the sample.' };
const EXAMPLE = { groups: [], tags: ['A day out'], badge: 'Soon' };

test('appends a silent 2.5 s end card', () => {
  const plan = buildScenePlan(board([scene(), scene({ role: 'close' })], { cards: CARDS }), {});
  assert.deepEqual(plan.scenes.at(-1), { type: 'end', role: 'end', startFrame: 180, frames: 75, captions: [], mouth: [] });
  assert.deepEqual(plan.cards, CARDS);
});

test('carries example and diagram', () => {
  const story = board([scene({ type: 'group', role: 'reveal', diagram: 'pile' })], { example: EXAMPLE });
  const plan = buildScenePlan(story, {});
  assert.deepEqual(plan.example, EXAMPLE);
  assert.equal(plan.scenes[0].diagram, 'pile');
});

test('adds nothing without the new fields', () => {
  const plan = buildScenePlan(board([scene()]), {});
  assert.ok(!('cards' in plan));
  assert.ok(!('example' in plan));
  assert.ok(!('diagram' in plan.scenes[0]));
  assert.ok(plan.scenes.every((s) => s.type !== 'end'));
});

test('counts the end card towards 90 seconds', () => {
  const scenes = Array.from({ length: 30 }, () => scene());
  assert.equal(buildScenePlan(board(scenes), {}).scenes.length, 30);
  assert.throws(() => buildScenePlan(board(scenes, { cards: CARDS }), {}), { name: 'RenderError', message: /the video is 92\.5 s; the limit is 90 s/ });
});

test('a start card goes first and every scene keeps its own speech', () => {
  const cards = { logo: 'logo.png', endLine: 'Bye.', start: true };
  const scenes = [scene({ type: 'explain', illustration: 'pile', narration: 'One.' }), scene({ type: 'brand', role: 'reveal', headline: '' }), scene({ type: 'explain', illustration: 'list', role: 'close', narration: 'Two.' })];
  const plan = buildScenePlan(board(scenes, { cards }), { 0: spoken(1), 2: spoken(2) });
  assert.deepEqual(plan.scenes.map((s) => [s.type, s.startFrame, s.frames, s.speech]), [
    ['start', 0, 87, undefined], ['explain', 87, 42, 0], ['brand', 129, 36, 1], ['explain', 165, 72, 2], ['end', 237, 75, undefined],
  ]);
  assert.equal(plan.scenes[1].illustration, 'pile');
});

test('without a start card the first scene opens the video', () => {
  const plan = buildScenePlan(board([scene()], { cards: { logo: 'logo.png', endLine: 'Bye.' } }), {});
  assert.deepEqual(plan.scenes.map((s) => [s.type, s.startFrame]), [['card', 0], ['end', 90]]);
});

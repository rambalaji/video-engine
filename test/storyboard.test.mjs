import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { loadStoryboard, spokenLines } from '../core/storyboard.mjs';
import { RenderError } from '../core/draft.mjs';

const TOKENS = {
  canvas: '#0B1220', textPrimary: '#F5F7FA', textSecondary: '#9AA4B2',
  accentGreen: '#34D399', accentBlue: '#4DA3FF', accentYellow: '#FBBF24',
  ambientGreen: 'rgba(52,211,153,0.18)', ambientBlue: 'rgba(77,163,255,0.18)', radiusFull: '999px',
};
const SCENE = { type: 'card', role: 'hook', headline: 'A headline', body: '', narration: '' };
const GOOD = {
  version: 1,
  theme: { wordmark: 'Acme', voice: { name: 'af_heart', pitch: 1.0 }, tokens: TOKENS },
  chip: 'Example figures',
  mascot: 'mascot',
  scenes: [SCENE],
};

const tempDir = () => mkdtemp(path.join(tmpdir(), 'story-'));

async function write(text) {
  const dir = await tempDir();
  await writeFile(path.join(dir, 'storyboard.json'), text);
  return dir;
}
const writeStory = (story) => write(JSON.stringify(story));
const scene = (changes) => ({ ...GOOD, scenes: [{ ...SCENE, ...changes }] });
const theme = (changes) => ({ ...GOOD, theme: { ...GOOD.theme, ...changes } });

test('a good storyboard loads', async () => {
  assert.deepEqual(await loadStoryboard(await writeStory(GOOD)), GOOD);
});

test('chip and mascot are optional', async () => {
  const story = { ...GOOD, chip: undefined, mascot: undefined };
  await loadStoryboard(await writeStory(story));
});

const BAD = {
  'another version': { ...GOOD, version: 2 },
  'unknown top field': { ...GOOD, extra: 1 },
  'unknown theme field': theme({ font: 'x' }),
  'unknown scene field': scene({ colour: 'red' }),
  'missing scene field': scene({ body: undefined }),
  'no scenes': { ...GOOD, scenes: [] },
  'unknown type': scene({ type: 'slide' }),
  'unknown role': scene({ role: 'intro' }),
  'empty headline': scene({ headline: '  ' }),
  'unfilled text': scene({ body: 'You pay {{fig:total_cost}}' }),
  'url token': theme({ tokens: { ...TOKENS, canvas: 'URL(https://example.com/a.png)' } }),
  'missing token': theme({ tokens: { ...TOKENS, canvas: undefined } }),
  'text pitch': theme({ voice: { name: 'af_heart', pitch: '1' } }),
  'group scene without chip': { ...scene({ type: 'group' }), chip: undefined },
  'group scene with proof role': scene({ type: 'group', role: 'proof' }),
  'mascot path': { ...GOOD, mascot: '../x' },
  'a list instead of an object': [GOOD],
};

for (const [name, story] of Object.entries(BAD)) {
  test(`rejects ${name}`, async () => {
    await assert.rejects(loadStoryboard(await writeStory(story)), RenderError);
  });
}

// Tokens are written into CSS, so only plain colours and lengths get through.
for (const [name, token, value] of [
  ['an image-set', 'canvas', 'image-set("https://example.com/a.png" 1x)'],
  ['an escaped url', 'canvas', 'u\\72l(https://example.com/a.png)'],
  ['a gradient breakout', 'ambientGreen', 'red, transparent), linear-gradient(red'],
  ['a trailing declaration', 'canvas', '#000000; color: red'],
  ['a radius that is not a length', 'radiusFull', 'calc(1px)'],
]) {
  test(`rejects ${name}`, async () => {
    const story = theme({ tokens: { ...TOKENS, [token]: value } });
    await assert.rejects(loadStoryboard(await writeStory(story)), RenderError);
  });
}

// The pitch is in semitones: zero is the voice as it is, below zero is lower.
for (const pitch of [0, -2]) {
  test(`accepts a pitch of ${pitch}`, async () => {
    const story = theme({ voice: { name: 'af_heart', pitch } });
    assert.equal((await loadStoryboard(await writeStory(story))).theme.voice.pitch, pitch);
  });
}

test('rejects text that is not JSON', async () => {
  await assert.rejects(loadStoryboard(await write('{nope')), RenderError);
});

test('rejects a missing folder', async () => {
  await assert.rejects(loadStoryboard('/nonexistent'), RenderError);
});

test('rejects a linked storyboard', async () => {
  const target = await writeStory(GOOD);
  const dir = await tempDir();
  await symlink(path.join(target, 'storyboard.json'), path.join(dir, 'storyboard.json'));
  await assert.rejects(loadStoryboard(dir), RenderError);
});

test('spoken lines skip silent scenes and keep their place', () => {
  const story = { scenes: [{ narration: '' }, { narration: 'Hello' }] };
  assert.deepEqual(spokenLines(story), [{ index: 1, text: 'Hello' }]);
});

const EXAMPLE = {
  groups: ['Rent', 'Power', 'Phone'].map((label, i) => ({
    label, count: '3 payments', name: label, amount: ['$1,450', '$120', '$45'][i],
  })),
  tags: ['Birthday', 'Holiday'],
  badge: 'Coming soon',
};
const CARDS = { logo: 'logo.png', endLine: 'See the sample.' };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const DIAGRAM_SCENE = { ...SCENE, type: 'group', diagram: 'pile' };

async function writeWithLogo(story, logo = PNG) {
  const dir = await writeStory(story);
  await writeFile(path.join(dir, 'logo.png'), logo);
  return dir;
}

const refuses = (dir, message) => assert.rejects(loadStoryboard(dir), { name: 'RenderError', message });
const groups = (changes) => ({ ...GOOD, example: { ...EXAMPLE, ...changes } });

test('accepts example, diagram and cards', async () => {
  const story = { ...GOOD, example: EXAMPLE, cards: CARDS, scenes: [DIAGRAM_SCENE] };
  assert.deepEqual(await loadStoryboard(await writeWithLogo(story)), story);
});

test('refuses a bad example', async () => {
  const [first, ...rest] = EXAMPLE.groups;
  const cases = [
    [{ groups: rest }, /example\.groups/],
    [{ groups: [...EXAMPLE.groups, first] }, /example\.groups/],
    [{ groups: [{ ...first, total: '$1' }, ...rest] }, /unknown field/],
    [{ groups: [{ ...first, label: '' }, ...rest] }, /is empty/],
    [{ groups: [{ ...first, amount: '{{amount}}' }, ...rest] }, /unfilled placeholder/],
    [{ tags: [] }, /example\.tags/],
    [{ tags: ['a', 'b', 'c', 'd'] }, /example\.tags/],
    [{ badge: undefined }, /badge/],
  ];
  for (const [changes, message] of cases) await refuses(await writeStory(groups(changes)), message);
});

test('refuses a bad diagram', async () => {
  const stories = [
    { ...GOOD, scenes: [DIAGRAM_SCENE] },
    { ...GOOD, example: EXAMPLE, scenes: [{ ...SCENE, type: 'group', diagram: 'spin' }] },
    { ...GOOD, example: EXAMPLE, scenes: [{ ...SCENE, diagram: 'pile' }] },
  ];
  for (const story of stories) await refuses(await writeStory(story), /diagram/);
});

test('refuses a bad cards block', async () => {
  const bad = [
    [{ ...CARDS, extra: 'x' }, /cards has an unknown field/],
    [{ endLine: 'x' }, /cards is missing "logo"/],
    [{ logo: 'logo.png' }, /cards is missing "endLine"/],
    [{ ...CARDS, endLine: '' }, /cards\.endLine is empty/],
    [{ ...CARDS, endLine: '{{line}}' }, /cards\.endLine has an unfilled placeholder/],
    [{ ...CARDS, logo: 'missing.png' }, /cards\.logo/],
    [{ ...CARDS, logo: '../logo.png' }, /cards\.logo/],
  ];
  for (const [cards, message] of bad) await refuses(await writeWithLogo({ ...GOOD, cards }), message);
  await refuses(await writeWithLogo({ ...GOOD, cards: CARDS }, 'not a png'), /cards\.logo/);
  const linked = await writeWithLogo({ ...GOOD, cards: { ...CARDS, logo: 'link.png' } });
  await symlink(path.join(linked, 'logo.png'), path.join(linked, 'link.png'));
  await refuses(linked, /cards\.logo/);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { BADGE_HEIGHT, GROUP_BLOCK, HEADER_HEIGHT, HEADER_INSET, ROW_HEIGHT, headerOpacity, mascotShown, rowLayout } from '../core/rows.mjs';
import { STEPS } from '../core/storyboard.mjs';

const SIZE = { width: 904, height: 700 };
const at = (step, p) => rowLayout(step, p, SIZE);
const byHeight = (rows) => [...rows].sort((a, b) => a.y - b.y).map((row) => row.group);

test('each step starts where the one before ends', () => {
  for (const [prev, next] of [['pile', 'sort'], ['sort', 'groups'], ['groups', 'tags']]) {
    assert.deepEqual(at(next, 0), at(prev, 1));
  }
});

test('always places nine rows, three per group, in a fixed order', () => {
  const order = [0, 1, 2].flatMap((group) => [0, 1, 2].map((index) => `${group}.${index}`));
  for (const step of STEPS) {
    for (const p of [0, 0.5, 1]) assert.deepEqual(at(step, p).map((row) => `${row.group}.${row.index}`), order);
  }
});

test('pile ends mixed', () => {
  const groups = byHeight(at('pile', 1));
  for (let i = 0; i + 2 < groups.length; i += 1) assert.ok(new Set(groups.slice(i, i + 3)).size > 1, `${groups}`);
});

test('pile starts above the box', () => {
  for (const row of at('pile', 0)) assert.ok(row.y < 0);
});

test('sort ends with matching rows together', () => {
  assert.deepEqual(byHeight(at('sort', 1)), [0, 0, 0, 1, 1, 1, 2, 2, 2]);
});

test('every step ends inside the box, with no two rows closer than a row', () => {
  for (const step of STEPS) {
    const rows = at(step, 1);
    for (const { x, y } of rows) assert.ok(x >= 0 && x <= SIZE.width && y >= 0 && y <= SIZE.height);
    const heights = rows.map((row) => row.y).sort((a, b) => a - b);
    for (let i = 1; i < heights.length; i += 1) assert.ok(heights[i] - heights[i - 1] >= 50, `${step}: ${heights}`);
  }
});

test('is deterministic', () => {
  assert.deepEqual(at('tags', 0.37), at('tags', 0.37));
});

test('the mascot leaves the room to a diagram', () => {
  assert.equal(mascotShown({ type: 'group', diagram: 'pile' }), false);
  assert.equal(mascotShown({ type: 'group' }), true);
});

test('a row still above the box is not drawn over the headline', () => {
  for (const row of at('pile', 0)) assert.equal(row.opacity, 0);
  for (const p of [0.25, 0.5, 0.75]) {
    for (const row of at('pile', p)) if (row.y < -ROW_HEIGHT) assert.equal(row.opacity, 0, `${p}: ${row.y}`);
  }
  for (const step of STEPS) for (const row of at(step, 1)) assert.equal(row.opacity, 1);
});

test('a group heading stays hidden while a row is still over it', () => {
  for (let i = 0; i <= 100; i += 1) {
    const progress = i / 100;
    const rows = at('groups', progress);
    for (let group = 0; group < 3; group += 1) {
      if (headerOpacity('groups', progress, group, SIZE) === 0) continue;
      const bottom = BADGE_HEIGHT + group * GROUP_BLOCK + HEADER_HEIGHT - HEADER_INSET;
      for (const row of rows) {
        const top = bottom - (HEADER_HEIGHT - HEADER_INSET);
        assert.ok(row.y >= bottom || row.y + ROW_HEIGHT <= top, `group ${group} at ${progress}`);
      }
    }
  }
});

test('group headings are fully shown once the move ends', () => {
  for (let group = 0; group < 3; group += 1) {
    assert.equal(headerOpacity('groups', 0, group, SIZE), 0);
    assert.equal(headerOpacity('groups', 1, group, SIZE), 1);
    assert.equal(headerOpacity('tags', 0, group, SIZE), 1);
  }
});

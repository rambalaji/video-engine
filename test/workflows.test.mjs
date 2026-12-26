import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const read = (file) => readFile(new URL(`../${file}`, import.meta.url), 'utf8');
const FILES = ['action.yml', '.github/workflows/test.yml'];

test('the action and workflow take no secrets and no pull_request_target', async () => {
  for (const file of FILES) assert.doesNotMatch(await read(file), /secrets\.|pull_request_target/, file);
});

test('the workflow token can only read', async () => {
  const workflow = await read('.github/workflows/test.yml');
  assert.match(workflow, /permissions:\n\s+contents: read\n/);
  assert.doesNotMatch(workflow, /:\s*write\b/);
  assert.match(workflow, /persist-credentials: false/);
});

test('every outside action is pinned to a commit', async () => {
  for (const file of FILES) {
    const uses = [...(await read(file)).matchAll(/uses:\s*(\S+)/g)].map((match) => match[1]);
    assert.ok(uses.length, file);
    for (const use of uses.filter((entry) => entry !== './')) assert.match(use, /@[0-9a-f]{40}$/, `${file}: ${use}`);
  }
});

test('the action uploads the video artifact, kept 90 days', async () => {
  const action = await read('action.yml');
  assert.match(action, /name: video\n/);
  assert.match(action, /retention-days: 90\n/);
  assert.match(action, /if-no-files-found: error\n/);
});

test('no input is pasted into a shell script', async () => {
  const action = await read('action.yml');
  const scripts = [...action.matchAll(/^( +)run: (\|\n(?:\1 .*\n)+|.*\n)/gm)].map((match) => match[2]);
  assert.ok(scripts.length);
  for (const script of scripts) assert.doesNotMatch(script, /\$\{\{/);
});

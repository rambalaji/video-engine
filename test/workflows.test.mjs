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
    for (const use of uses.filter((entry) => entry !== './engine')) assert.match(use, /@[0-9a-f]{40}$/, `${file}: ${use}`);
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

test('every dependency install skips the graphics-card download', async () => {
  for (const file of FILES) {
    const steps = (await read(file)).split(/\n(?= +- )/).filter((step) => /run: npm ci/.test(step));
    assert.ok(steps.length > 0, file);
    for (const step of steps) assert.match(step, /ONNXRUNTIME_NODE_INSTALL_CUDA: skip/, file);
  }
});

test('the render step runs outside the calling repository and still finds its folder', async () => {
  const step = (await read('action.yml')).split(/\n(?= +- )/).find((part) => part.includes('id: render'));
  assert.ok(step);
  assert.match(step, /working-directory: \$\{\{ github\.action_path \}\}/);
  assert.match(step, /VIDEO_DIR="\$GITHUB_WORKSPACE\/\$VIDEO_DIR"/);
});

test('the test job installs the video tools the tests call', async () => {
  assert.match(await read('.github/workflows/test.yml'), /apt-get install -y ffmpeg[\s\S]*run: npm test/);
});

test('the action job proves a browser planted in the calling folder is ignored', async () => {
  const job = (await read('.github/workflows/test.yml')).split('\n  action:\n')[1];
  assert.ok(job);
  // The engine sits below the caller's folder, as it does when another repository uses it.
  assert.match(job, /path: engine\n/);
  const order = ['name: plant a browser', 'name: the planted browser is where a render from here would look', 'uses: ./engine\n', 'name: the planted browser never ran']
    .map((part) => job.indexOf(part));
  assert.ok(order.every((at) => at >= 0), `missing step: ${order}`);
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.match(job, /test ! -e "\$RUNNER_TEMP\/planted-ran"/);
});

test('the action job checks the files a caller downloads', async () => {
  const job = (await read('.github/workflows/test.yml')).split('\n  action:\n')[1];
  const order = ['uses: ./engine\n', 'uses: actions/download-artifact@', 'name: the download is a tall video with its meta']
    .map((part) => job.indexOf(part));
  assert.ok(order.every((at) => at >= 0), `missing step: ${order}`);
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.match(job, /ffprobe/);
});

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SOURCE = /\.(mjs|js|jsx|ts|tsx|json)$/;
const REMOTION_IMPORT = /(from\s+|import\s*\(\s*|require\s*\(\s*|^\s*import\s+)['"](remotion|@remotion\/)/m;

const files = readdirSync(ROOT, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => relative(ROOT, join(entry.parentPath, entry.name)).split(sep))
  .filter((parts) => !parts.includes('node_modules'));
const outside = (folder) => files.filter((parts) => parts[0] !== folder).map((parts) => parts.join('/'));
const read = (file) => readFileSync(join(ROOT, file), 'utf8');

/** Everything that would be published: not dependencies, not downloaded models, not git's own store. */
const trackedTextFiles = () => files
  .filter((parts) => !['models', '.git', '.superpowers'].includes(parts[0]))
  .map((parts) => parts.join('/'));

/** The hashes of the listed names found in text. Hyphens and underscores do not split a name. */
function banned(text, list) {
  const words = text.toLowerCase().replace(/[-_]/g, '').split(/[^a-z0-9]+/);
  return list.filter(({ length, sha256 }) => words.some((word) => {
    for (let at = 0; at + length <= word.length; at += 1) {
      if (hash(word.slice(at, at + length)) === sha256) return true;
    }
    return false;
  })).map(({ sha256 }) => sha256);
}

test('only remotion/ imports Remotion', () => {
  const sources = outside('remotion').filter((file) => SOURCE.test(file) && !file.startsWith('test/'));
  assert.ok(sources.length > 0);
  assert.deepEqual(sources.filter((file) => REMOTION_IMPORT.test(read(file))), []);
});

const hashes = JSON.parse(readFileSync(new URL('./brand-hashes.json', import.meta.url), 'utf8'));
const hash = (word) => createHash('sha256').update(word).digest('hex');

test('the list of banned names is present', () => {
  assert.ok(hashes.length >= 2);
  for (const { length, sha256 } of hashes) assert.ok(length > 2 && /^[0-9a-f]{64}$/.test(sha256));
});

test('the guard finds a banned name inside a longer or hyphenated word', () => {
  const planted = [{ length: 6, sha256: hash('zzacme') }];
  for (const text of ['const zzAcmeWeb = 1', 'projects/zz-acme.yaml', 'ZZ_ACME']) {
    assert.deepEqual(banned(text, planted), [planted[0].sha256], text);
  }
  assert.deepEqual(banned('zz and acme', planted), []);
});

test('no file holds a banned name', () => {
  const files = trackedTextFiles();
  assert.ok(files.length > 0);
  for (const file of files) assert.deepEqual(banned(`${read(file)}\n${file}`, hashes), [], file);
});

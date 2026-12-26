/** Reads and validates meta.json, which travels with the video to whoever posts it. */
import { lstat, readFile } from 'node:fs/promises';
import path from 'node:path';

import { RenderError } from './draft.mjs';

const KEYS = ['id', 'title', 'description'];
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

function check(ok, message) {
  if (!ok) throw new RenderError(`meta.json: ${message}`);
}

export async function loadMeta(dir) {
  const file = path.join(dir, 'meta.json');
  let meta;
  try {
    check((await lstat(file)).isFile(), 'must be a regular file');
    meta = JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    if (error instanceof RenderError) throw error;
    throw new RenderError(`meta.json: cannot be read (${error.code ?? error.name})`);
  }

  check(meta !== null && typeof meta === 'object' && !Array.isArray(meta), 'must be an object');
  check(Object.keys(meta).length === KEYS.length && KEYS.every((key) => typeof meta[key] === 'string'),
    `must hold exactly the text fields ${KEYS.join(', ')}`);
  check(ID.test(meta.id), 'id must be lower-case letters, digits and hyphens');
  check(meta.title.trim() !== '', 'title is empty');
  check(![meta.title, meta.description].some((text) => /\{\{|\}\}/.test(text)), 'holds an unfilled {{placeholder}}');
  return meta;
}

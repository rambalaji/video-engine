/** Reads and validates mascot.json and its PNG layers. Renderer-independent. */
import { lstat, readFile } from 'node:fs/promises';
import path from 'node:path';

import { RenderError } from './draft.mjs';
import { MASCOT_LAYERS } from './mascot-layers.mjs';

const NUMBERS = { motion: ['bob_pixels', 'bob_seconds', 'tilt_degrees', 'squash'], blink: ['every_seconds', 'seconds'] };
const POSITIVE = new Set(['bob_seconds', 'every_seconds']);

// lstat, never stat: a link could pull a file from the build machine into a public video.
const stats = (file) => lstat(file).catch(() => null);

export async function loadMascot(dir) {
  if (!(await stats(dir))?.isDirectory()) throw new RenderError('the mascot folder is missing or is a link');
  if (!(await stats(path.join(dir, 'mascot.json')))?.isFile()) throw new RenderError('mascot.json is missing or is a link');
  let mascot;
  try {
    mascot = JSON.parse(await readFile(path.join(dir, 'mascot.json'), 'utf8'));
  } catch (err) {
    throw new RenderError(`cannot read mascot.json: ${err.message}`);
  }
  const names = Object.keys(mascot?.layers ?? {});
  const unknown = names.find((name) => !MASCOT_LAYERS.includes(name));
  if (unknown) throw new RenderError(`mascot.json: unknown layer "${unknown}"`);
  for (const name of MASCOT_LAYERS) {
    const file = mascot.layers?.[name];
    if (typeof file !== 'string') throw new RenderError(`mascot.json: the "${name}" layer is missing`);
    if (path.basename(file) !== file) throw new RenderError(`mascot.json: "${file}" is not a plain file name`);
    if (!(await stats(path.join(dir, file)))?.isFile()) throw new RenderError(`mascot file ${file} is missing or is a link`);
  }
  for (const [section, keys] of Object.entries(NUMBERS)) {
    for (const key of keys) {
      const value = mascot[section]?.[key];
      if (!Number.isFinite(value) || value < 0 || (POSITIVE.has(key) && value === 0)) {
        throw new RenderError(`mascot.json: ${section}.${key} must be a usable number`);
      }
    }
  }
  return mascot;
}

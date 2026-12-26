/** node speak/fetch-model.mjs: downloads the pinned model into models/, keeping only files that match. */
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RenderError } from '../core/draft.mjs';
import { PINS, verifyModelFile } from './kokoro.mjs';

const MODELS = fileURLToPath(new URL('../models', import.meta.url));

export async function fetchModel({ modelsDir = MODELS, fetch = globalThis.fetch, pins = PINS } = {}) {
  for (const name of pins.files) {
    const url = `https://huggingface.co/${pins.id}/resolve/${pins.revision}/${name}`;
    const response = await fetch(url);
    if (!response.ok) throw new RenderError(`${url}: download failed with ${response.status}`);
    const target = path.join(modelsDir, pins.id, name);
    const partial = `${target}.partial`;
    await mkdir(path.dirname(target), { recursive: true });
    try {
      await writeFile(partial, Buffer.from(await response.arrayBuffer()));
      await verifyModelFile(partial, name, pins);
      await rename(partial, target);
    } finally {
      await rm(partial, { force: true });
    }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    await fetchModel();
  } catch (error) {
    process.stderr.write(`${error instanceof RenderError ? error.message : error.stack}\n`);
    process.exitCode = 1;
  }
}

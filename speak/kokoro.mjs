/** Kokoro behind the synth contract. Every file it loads is pinned in model.json and checked first. */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RenderError } from '../core/draft.mjs';

const here = (relative) => fileURLToPath(new URL(relative, import.meta.url));

export const PINS = Object.freeze(JSON.parse(await readFile(here('./model.json'), 'utf8')));

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
/** Git's object id, which the model repo publishes at a revision for files it does not keep in LFS. */
const gitBlob = (bytes) => createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');

async function verify(file, expected, kind, digest) {
  let bytes;
  try {
    bytes = await readFile(file);
  } catch (err) {
    throw new RenderError(`cannot read ${file}: ${err.message}`);
  }
  const actual = digest(bytes);
  if (actual !== expected) throw new RenderError(`${file}: ${kind} ${actual}, expected ${expected}`);
}

/** modelsDir holds <PINS.id>/<PINS.files>, downloaded at PINS.revision; nothing is fetched here. */
export function createKokoroSynth({ modelsDir = here('../models'), voicesDir = here('../node_modules/kokoro-js/voices'), pins = PINS } = {}) {
  let loading;
  const verified = new Set();

  async function load() {
    const [{ env }, { KokoroTTS }] = await Promise.all([import('@huggingface/transformers'), import('kokoro-js')]);
    env.allowRemoteModels = false;
    env.localModelPath = modelsDir;
    env.allowLocalModels = true;
    // The library reads its caches before the local folder, so a cached file would load unverified.
    env.useFSCache = false;
    env.useBrowserCache = false;
    env.useCustomCache = false;
    return KokoroTTS.from_pretrained(pins.id, { dtype: pins.dtype, device: pins.device });
  }

  async function check(file, expected, kind = 'sha256', digest = sha256) {
    if (verified.has(file)) return;
    await verify(file, expected, kind, digest);
    verified.add(file);
  }

  async function checkOtherModelFiles() {
    for (const name of pins.files.filter((entry) => entry !== pins.model.file)) {
      const file = path.join(modelsDir, pins.id, name);
      const blob = pins.blobs?.[name];
      if (!blob) throw new RenderError(`${file} is not pinned`);
      await check(file, blob, 'git blob', gitBlob);
    }
  }

  return async (text, { voice, speed }) => {
    await check(path.join(modelsDir, pins.id, pins.model.file), pins.model.sha256);
    await check(path.join(voicesDir, `${voice}.bin`), pins.voices[voice]);
    await checkOtherModelFiles();
    loading ??= load();
    const audio = await (await loading).generate(text, { voice, speed });
    return { samples: audio.audio, rate: audio.sampling_rate };
  };
}

export const kokoroSynth = createKokoroSynth();

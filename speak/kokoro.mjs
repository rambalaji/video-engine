/** Kokoro behind the synth contract. Every file it loads is pinned in model.json and checked first. */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RenderError } from '../core/draft.mjs';

const here = (relative) => fileURLToPath(new URL(relative, import.meta.url));

export const PINS = Object.freeze(JSON.parse(await readFile(here('./model.json'), 'utf8')));

/** The voice model reads this many tokens and silently drops the rest. */
const MAX_SPEECH_TOKENS = 509;
/** The tokenizer adds a start and an end token around the text. */
const EDGE_TOKENS = 2;

export function refuseTruncation(tts) {
  const tokenize = tts.tokenizer;
  tts.tokenizer = (text, options) => {
    const encoded = tokenize(text, { ...options, truncation: false });
    if (encoded.input_ids.dims.at(-1) - EDGE_TOKENS > MAX_SPEECH_TOKENS) {
      throw new RenderError('a narration is too long for the voice model; split it into two scenes');
    }
    return encoded;
  };
  return tts;
}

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

/** Throws unless `file` holds the pinned bytes of the model file called `name`. */
export async function verifyModelFile(file, name, pins = PINS) {
  if (name === pins.model.file) return verify(file, pins.model.sha256, 'sha256', sha256);
  const blob = pins.blobs?.[name];
  if (!blob) throw new RenderError(`${file} is not pinned`);
  return verify(file, blob, 'git blob', gitBlob);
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
    return refuseTruncation(await KokoroTTS.from_pretrained(pins.id, { dtype: pins.dtype, device: pins.device }));
  }

  async function once(file, run) {
    if (verified.has(file)) return;
    await run();
    verified.add(file);
  }

  const checkModel = (name) => {
    const file = path.join(modelsDir, pins.id, name);
    return once(file, () => verifyModelFile(file, name, pins));
  };

  return async (text, { voice, speed }) => {
    await checkModel(pins.model.file);
    const voiceFile = path.join(voicesDir, `${voice}.bin`);
    await once(voiceFile, () => verify(voiceFile, pins.voices[voice], 'sha256', sha256));
    for (const name of pins.files.filter((entry) => entry !== pins.model.file)) await checkModel(name);
    loading ??= load();
    const audio = await (await loading).generate(text, { voice, speed });
    return { samples: audio.audio, rate: audio.sampling_rate };
  };
}

export const kokoroSynth = createKokoroSynth();

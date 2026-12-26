/** Shared by render-frames.mjs and render-reel.mjs: <draft.json> <outdir> --brand brand.json. */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';

import { loadInputs, RenderError, spokenLines } from './core/draft.mjs';
import { buildScenePlan } from './core/scene-plan.mjs';
import { render } from './remotion/index.mjs';
import { speak } from './speak/index.mjs';

function parse(argv) {
  try {
    const { values, positionals } = parseArgs({ args: argv, allowPositionals: true, options: { brand: { type: 'string' } } });
    if (positionals.length !== 2 || !values.brand) throw new Error('wrong arguments');
    return { draftPath: positionals[0], outDir: positionals[1], brandPath: values.brand };
  } catch {
    throw new RenderError('usage: <draft.json> <outdir> --brand brand.json');
  }
}

async function build(mode, argv) {
  const { draftPath, outDir, brandPath } = parse(argv);
  const { draft, brand, brandSha256 } = await loadInputs(draftPath, brandPath);
  const lines = spokenLines(draft);
  const speech = await mkdtemp(path.join(tmpdir(), 'engine-speech-'));
  try {
    const audio = lines.length ? await speak(lines, brand.voice, speech) : {};
    const plan = buildScenePlan(draft, brand, audio);
    // The mascot files travel beside brand.json.
    const manifest = await render(plan, { mascotDir: path.dirname(path.resolve(brandPath)), audio }, outDir, mode);
    return { ...manifest, tokens_version: brand.tokens_version, brand_sha256: brandSha256 };
  } finally {
    await rm(speech, { recursive: true, force: true });
  }
}

/** Stdout carries the manifest and nothing else. Exit 2 for a refused render, 1 for anything else. */
export async function main(mode, argv = process.argv.slice(2)) {
  console.log = console.info = console.warn = console.error;
  try {
    process.stdout.write(`${JSON.stringify(await build(mode, argv))}\n`);
  } catch (err) {
    const refused = err instanceof RenderError;
    process.stderr.write(`${refused ? err.message : (err.stack ?? err)}\n`);
    process.exitCode = refused ? 2 : 1;
  }
}

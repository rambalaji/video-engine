/** node cli.mjs <dir> <outdir>: a folder with a storyboard becomes video.mp4 and meta.json. */
import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RenderError } from './core/draft.mjs';
import { loadMeta } from './core/meta.mjs';
import { buildScenePlan } from './core/scene-plan.mjs';
import { loadStoryboard, spokenLines } from './core/storyboard.mjs';
import { render, VIDEO } from './remotion/index.mjs';
import { speak } from './speak/index.mjs';

const META = 'meta.json';
const USAGE = 'usage: node cli.mjs <dir> <outdir>';

const real = (dir) => realpath(dir).catch(() => path.resolve(dir));

/** Returns the render manifest. Leaves both outputs in `outDir`, or neither. */
export async function main(dir, outDir) {
  // The output names are removed first, so the input folder must never be the target.
  if ((await real(dir)) === (await real(outDir))) throw new RenderError('the output folder cannot be the input folder');
  const clear = () => Promise.all([VIDEO, META].map((name) => rm(path.join(outDir, name), { force: true })));
  await clear();
  const speech = await mkdtemp(path.join(tmpdir(), 'engine-speech-'));
  try {
    const meta = await loadMeta(dir);
    const storyboard = await loadStoryboard(dir);
    const lines = spokenLines(storyboard);
    const audio = lines.length ? await speak(lines, storyboard.theme.voice, speech) : {};
    const plan = buildScenePlan(storyboard, audio);
    const mascotDir = storyboard.mascot ? path.join(dir, storyboard.mascot) : null;
    const logoFile = storyboard.cards ? path.join(dir, storyboard.cards.logo) : null;
    const wordmarkFile = storyboard.cards?.wordmark ? path.join(dir, storyboard.cards.wordmark) : null;
    const manifest = await render(plan, { mascotDir, logoFile, wordmarkFile, audio }, outDir);
    await writeFile(path.join(outDir, META), `${JSON.stringify(meta, null, 2)}\n`);
    return manifest;
  } catch (error) {
    await clear();
    throw error;
  } finally {
    await rm(speech, { recursive: true, force: true });
  }
}

/** Stdout carries the manifest and nothing else. Exit 2 for a refused render, 1 for anything else. */
async function run(argv) {
  console.log = console.info = console.warn = console.error;
  try {
    if (argv.length !== 2) throw new RenderError(USAGE);
    process.stdout.write(`${JSON.stringify(await main(...argv))}\n`);
  } catch (error) {
    const refused = error instanceof RenderError;
    process.stderr.write(`${refused ? error.message : (error.stack ?? error)}\n`);
    process.exitCode = refused ? 2 : 1;
  }
}

if (process.argv[1] && (await real(process.argv[1])) === fileURLToPath(import.meta.url)) {
  // Remotion runs a browser it finds under the working folder, so work from the engine's own, never the caller's.
  const args = process.argv.slice(2).map((arg) => path.resolve(arg));
  process.chdir(path.dirname(fileURLToPath(import.meta.url)));
  await run(args);
}

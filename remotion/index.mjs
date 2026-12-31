/** The renderer interface: render(scenePlan, assets, outDir) -> manifest. Swap this folder to swap renderers. */
import { createHash } from 'node:crypto';
import { copyFile, mkdir, mkdtemp, readFile, rename, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { bundle } from '@remotion/bundler';
import { renderMedia, renderStill, selectComposition } from '@remotion/renderer';

import { RenderError } from '../core/draft.mjs';
import { loadMascot } from '../core/mascot.mjs';

export const TEMPLATE_VERSION = 'engine-1';
export const VIDEO = 'video.mp4';
const PARTIAL = 'video.partial.mp4';
const ENTRY = fileURLToPath(new URL('Root.jsx', import.meta.url));

/** Width over height, read from the PNG header the storyboard check already confirmed. */
async function pngAspect(file) {
  const head = (await readFile(file)).subarray(16, 24);
  return head.readUInt32BE(0) / head.readUInt32BE(4);
}

async function stage(mascot, assets, work) {
  const publicDir = path.join(work, 'public');
  await mkdir(publicDir);
  for (const file of Object.values(mascot?.layers ?? {})) {
    await copyFile(path.join(assets.mascotDir, file), path.join(publicDir, file));
  }
  if (assets.logoFile) {
    await mkdir(path.join(publicDir, 'logo'));
    await copyFile(assets.logoFile, path.join(publicDir, 'logo', 'card.png'));
  }
  if (assets.wordmarkFile) await copyFile(assets.wordmarkFile, path.join(publicDir, 'logo', 'wordmark.png'));
  const audio = {};
  for (const [index, { file }] of Object.entries(assets.audio)) {
    audio[index] = `speech-${index}.wav`;
    await copyFile(file, path.join(publicDir, audio[index]));
  }
  return { publicDir, audio };
}

async function draw(plan, mascot, assets, outDir, work) {
  const { publicDir, audio } = await stage(mascot, assets, work);
  const serveUrl = await bundle({ entryPoint: ENTRY, publicDir, outDir: path.join(work, 'bundle') });
  const inputProps = { plan, mascot, audio, logoAspect: assets.logoFile ? await pngAspect(assets.logoFile) : 1 };
  // Unset, Remotion fetches its own headless browser.
  const options = { serveUrl, inputProps, logLevel: 'error', browserExecutable: process.env.BROWSER_EXECUTABLE || null };
  const composition = await selectComposition({ ...options, id: 'video' });

  // Stills first: text that does not fit fails here, before any video is written.
  for (const [index, scene] of plan.scenes.entries()) {
    const output = path.join(work, `scene-${index + 1}.png`);
    await renderStill({ ...options, composition, frame: scene.startFrame + scene.frames - 1, output });
  }

  const partial = path.join(outDir, PARTIAL);
  try {
    await renderMedia({ ...options, composition, codec: 'h264', pixelFormat: 'yuv420p', colorSpace: 'bt709', audioCodec: 'aac', enforceAudioTrack: true, outputLocation: partial });
    const sha256 = createHash('sha256').update(await readFile(partial)).digest('hex');
    await rename(partial, path.join(outDir, VIDEO));
    return {
      template_version: TEMPLATE_VERSION,
      preset: 'reel',
      file: VIDEO,
      width: plan.width,
      height: plan.height,
      fps: plan.fps,
      duration_seconds: composition.durationInFrames / plan.fps,
      frames: plan.scenes.map((scene) => scene.role),
      sha256,
    };
  } finally {
    await rm(partial, { force: true });
  }
}

export async function render(plan, assets, outDir) {
  const mascot = assets.mascotDir ? await loadMascot(assets.mascotDir) : null;
  await mkdir(outDir, { recursive: true });
  await rm(path.join(outDir, VIDEO), { force: true });
  const work = await mkdtemp(path.join(tmpdir(), 'engine-render-'));
  try {
    return await draw(plan, mascot, assets, outDir, work);
  } catch (err) {
    if (/overflows its box/.test(err.message)) throw new RenderError(err.message.split('\n')[0]);
    throw err;
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

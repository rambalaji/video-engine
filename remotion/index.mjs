/** The renderer interface: render(scenePlan, assets, outDir, mode) -> manifest. Swap this folder to swap renderers. */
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
const REEL = 'reel.mp4';
const PARTIAL = 'reel.partial.mp4';
const ENTRY = fileURLToPath(new URL('Root.jsx', import.meta.url));

async function stage(mascot, assets, work) {
  const publicDir = path.join(work, 'public');
  await mkdir(publicDir);
  for (const file of Object.values(mascot.layers)) {
    await copyFile(path.join(assets.mascotDir, file), path.join(publicDir, file));
  }
  const audio = {};
  for (const [index, { file }] of Object.entries(assets.audio)) {
    audio[index] = `speech-${index}.wav`;
    await copyFile(file, path.join(publicDir, audio[index]));
  }
  return { publicDir, audio };
}

async function draw(plan, mascot, assets, outDir, mode, work) {
  const { publicDir, audio } = await stage(mascot, assets, work);
  const serveUrl = await bundle({ entryPoint: ENTRY, publicDir, outDir: path.join(work, 'bundle') });
  const inputProps = { plan, mascot, audio };
  // Unset, Remotion fetches its own headless browser.
  const options = { serveUrl, inputProps, logLevel: 'error', browserExecutable: process.env.BROWSER_EXECUTABLE || null };
  const composition = await selectComposition({ ...options, id: 'video' });

  // Stills first, in both modes: text that does not fit fails here, before any video is written.
  const frames = [];
  for (const [index, scene] of plan.scenes.entries()) {
    const file = `frame-${index + 1}-${scene.role}.png`;
    const output = path.join(mode === 'frames' ? outDir : work, file);
    await renderStill({ ...options, composition, frame: scene.startFrame + scene.frames - 1, output });
    frames.push({ file, role: scene.role, width: plan.width, height: plan.height });
  }
  const common = { template_version: TEMPLATE_VERSION, preset: 'reel' };
  if (mode === 'frames') return { ...common, frames };

  const partial = path.join(outDir, PARTIAL);
  try {
    await renderMedia({ ...options, composition, codec: 'h264', pixelFormat: 'yuv420p', colorSpace: 'bt709', audioCodec: 'aac', enforceAudioTrack: true, outputLocation: partial });
    const sha256 = createHash('sha256').update(await readFile(partial)).digest('hex');
    await rename(partial, path.join(outDir, REEL));
    return {
      ...common,
      file: REEL,
      width: plan.width,
      height: plan.height,
      fps: plan.fps,
      ...(plan.scenes[0].type === 'group' ? { diagram: 'group' } : {}),
      duration_seconds: composition.durationInFrames / plan.fps,
      frames: plan.scenes.map((scene) => scene.role),
      sha256,
    };
  } finally {
    await rm(partial, { force: true });
  }
}

export async function render(plan, assets, outDir, mode) {
  if (mode !== 'frames' && mode !== 'reel') throw new Error(`unknown mode ${mode}`);
  const mascot = await loadMascot(assets.mascotDir);
  await mkdir(outDir, { recursive: true });
  await rm(path.join(outDir, REEL), { force: true });
  const work = await mkdtemp(path.join(tmpdir(), 'engine-render-'));
  try {
    return await draw(plan, mascot, assets, outDir, mode, work);
  } catch (err) {
    if (/overflows its box/.test(err.message)) throw new RenderError(err.message.split('\n')[0]);
    throw err;
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

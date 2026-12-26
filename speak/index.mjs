/** speak(lines, voice) -> one WAV per line, with the length and mouth levels the scene plan needs. */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { RenderError } from '../core/draft.mjs';
import { FPS } from '../core/scene-plan.mjs';
import { kokoroSynth, PINS } from './kokoro.mjs';

const SEMITONES_PER_OCTAVE = 12;
const MOUTH_LEVELS = 3;
const SILENCE_RMS = 0.005;

/** Linear resampling: factor > 1 gives fewer samples, so the same playback rate sounds higher. */
function resample(samples, factor) {
  if (factor === 1) return samples;
  const out = new Float32Array(Math.round(samples.length / factor));
  for (let i = 0; i < out.length; i += 1) {
    const at = i * factor;
    const low = Math.floor(at);
    const next = samples[Math.min(low + 1, samples.length - 1)];
    out[i] = samples[low] + (next - samples[low]) * (at - low);
  }
  return out;
}

function mouthLevels(samples, rate, where) {
  const frames = Math.ceil((samples.length * FPS) / rate);
  const rms = Array.from({ length: frames }, (_, i) => {
    const part = samples.subarray(Math.floor((i * rate) / FPS), Math.floor(((i + 1) * rate) / FPS));
    return Math.sqrt(part.reduce((sum, value) => sum + value * value, 0) / (part.length || 1));
  });
  const peak = rms.reduce((max, value) => Math.max(max, value), 0);
  if (!(peak >= SILENCE_RMS)) throw new RenderError(`${where}: the speech is silent`);
  return rms.map((value) => (value < SILENCE_RMS ? 0 : Math.ceil((value / peak) * MOUTH_LEVELS)));
}

function wav(samples, rate) {
  const out = Buffer.alloc(44 + samples.length * 2);
  out.write('RIFF', 0);
  out.writeUInt32LE(out.length - 8, 4);
  out.write('WAVEfmt ', 8);
  out.writeUInt32LE(16, 16); // fmt chunk size
  out.writeUInt16LE(1, 20); // PCM
  out.writeUInt16LE(1, 22); // mono
  out.writeUInt32LE(rate, 24);
  out.writeUInt32LE(rate * 2, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write('data', 36);
  out.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((value, i) => out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, value)) * 32767), 44 + i * 2));
  return out;
}

export async function speak(lines, voice, outDir, synth = kokoroSynth) {
  if (!voice?.name) throw new RenderError('the brand has no voice');
  if (!Object.hasOwn(PINS.voices, voice.name)) {
    throw new RenderError(`unknown voice "${voice.name}"; pinned: ${Object.keys(PINS.voices).join(', ')}`);
  }
  // Speak slower by the pitch factor, then resample by it: the pitch moves and the tempo does not.
  const factor = 2 ** ((voice.pitch ?? 0) / SEMITONES_PER_OCTAVE);
  await mkdir(outDir, { recursive: true });
  const audio = {};
  for (const { index, text } of lines) {
    const where = `line ${index}`;
    const spoken = await synth(text, { voice: voice.name, speed: 1 / factor });
    if (!spoken.samples?.length || !(spoken.rate > 0)) throw new RenderError(`${where}: no speech`);
    const samples = resample(spoken.samples, factor);
    const levels = mouthLevels(samples, spoken.rate, where);
    const file = path.join(outDir, `line-${index}.wav`);
    await writeFile(file, wav(samples, spoken.rate));
    audio[index] = { file, seconds: samples.length / spoken.rate, levels };
  }
  return audio;
}

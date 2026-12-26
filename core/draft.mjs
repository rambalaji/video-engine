/** Reads the draft and brand, validates what will be drawn, and substitutes figures. The only I/O in core/. */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

export const ROLES = Object.freeze(['hook', 'ache', 'reveal', 'proof', 'close']);
const PLACEHOLDER = /\{\{fig:([a-z][a-z0-9_]{2,40})\}\}/g;

export class RenderError extends Error {
  name = 'RenderError';
}

async function readJson(path) {
  try {
    const bytes = await readFile(path);
    return { bytes, value: JSON.parse(bytes.toString('utf8')) };
  } catch (err) {
    throw new RenderError(`cannot read ${path}: ${err.message}`);
  }
}

export async function loadInputs(draftPath, brandPath) {
  const draft = await readJson(draftPath);
  const brand = await readJson(brandPath);
  return { draft: draft.value, brand: brand.value, brandSha256: createHash('sha256').update(brand.bytes).digest('hex') };
}

function substitute(text, figures, where) {
  const out = text.replace(PLACEHOLDER, (_, name) => {
    const figure = figures.find((item) => item.placeholder === name);
    if (!figure) throw new RenderError(`${where}: unknown figure "${name}"`);
    return figure.value;
  });
  if (out.includes('{{') || out.includes('}}')) throw new RenderError(`${where}: braces left in the text`);
  return out;
}

/** The draft's frames as they will be shown and spoken: validated, with figures filled in. */
export function drawnFrames(draft) {
  if (!draft || typeof draft !== 'object') throw new RenderError('the draft is not an object');
  if (draft.kind !== undefined && draft.kind !== 'social') throw new RenderError(`cannot draw a "${draft.kind}" draft`);
  if (!Array.isArray(draft.frames) || draft.frames.length === 0) throw new RenderError('the draft has no frames');
  return draft.frames.map((frame, index) => {
    const where = `frames[${index}]`;
    if (!ROLES.includes(frame.role)) throw new RenderError(`${where}: unknown role ${JSON.stringify(frame.role)}`);
    const text = (name) => substitute(frame[name] ?? '', draft.figures ?? [], `${where}.${name}`);
    const drawn = { role: frame.role, headline: text('headline'), body: text('body'), narration: text('narration') };
    if (!drawn.headline.trim()) throw new RenderError(`${where}: the headline is empty`);
    return drawn;
  });
}

export function spokenLines(draft) {
  return drawnFrames(draft).flatMap(({ narration }, index) => (narration ? [{ index, text: narration }] : []));
}

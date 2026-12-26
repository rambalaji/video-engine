/** Caption pages for one spoken line, timed in proportion to their length. */
import { RenderError } from './draft.mjs';

export const CAPTION_CHARS = 42;

export function pages(text) {
  const out = [];
  for (const word of text.split(' ')) {
    if (word.length > CAPTION_CHARS) throw new RenderError(`a word is longer than a caption: "${word}"`);
    const last = out.at(-1);
    if (last !== undefined && last.length + 1 + word.length <= CAPTION_CHARS) out[out.length - 1] = `${last} ${word}`;
    else out.push(word);
  }
  return out;
}

/** `totalFrames` is the length of the audio; pages are contiguous and fill it exactly. */
export function timedCaptions(text, totalFrames) {
  const texts = pages(text);
  if (texts.length > totalFrames) throw new RenderError('the audio is too short for its captions');
  const chars = texts.reduce((sum, page) => sum + page.length, 0);
  let seen = 0;
  let startFrame = 0;
  return texts.map((page, index) => {
    seen += page.length;
    const left = texts.length - index - 1;
    const end = Math.min(totalFrames - left, Math.max(startFrame + 1, Math.round((totalFrames * seen) / chars)));
    const caption = { text: page, startFrame, frames: end - startFrame };
    startFrame = end;
    return caption;
  });
}

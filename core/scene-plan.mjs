/** Turns a storyboard and the speech timings into the plain plan a renderer draws. */
import { timedCaptions } from './captions.mjs';
import { RenderError } from './draft.mjs';

export const FPS = 30;
export const WIDTH = 1080;
export const HEIGHT = 1920;
export const UNNARRATED_FRAMES = 90;
export const TAIL_FRAMES = 12;
export const MAX_SECONDS = 90;
export const END_CARD_FRAMES = 75;
// The start card: 2.2 s of logo and name, then 0.7 s while the logo moves to the corner.
export const START_CARD_FRAMES = 87;
export const BRAND_FRAMES = 36;

function timing(type, narration, audio, index) {
  if (type === 'brand') return { frames: BRAND_FRAMES, captions: [], levels: [] };
  if (!narration) return { frames: UNNARRATED_FRAMES, captions: [], levels: [] };
  if (!(audio?.seconds > 0)) throw new RenderError(`scene ${index + 1}: no audio for the narration`);
  const spoken = Math.ceil(audio.seconds * FPS);
  return { frames: spoken + TAIL_FRAMES, captions: timedCaptions(narration, spoken), levels: audio.levels };
}

/** `audio` is {[scene index]: {seconds, levels}}; levels are one mouth opening per video frame. */
export function buildScenePlan(storyboard, audio) {
  const { cards, example, document } = storyboard;
  const start = cards?.start === true;
  let startFrame = start ? START_CARD_FRAMES : 0;
  const scenes = storyboard.scenes.map(({ type, role, headline, body, narration, diagram, illustration }, index) => {
    const { frames, captions, levels } = timing(type, narration, audio[index], index);
    const mouth = Array.from({ length: frames }, (_, at) => levels[at] ?? 0);
    const scene = {
      type, role, headline, body, speech: index, startFrame, frames, captions, mouth, ...(diagram && { diagram }), ...(illustration && { illustration }),
    };
    startFrame += frames;
    return scene;
  });
  // Audio is keyed by storyboard scene index, so the start card goes in front only after timing.
  if (start) scenes.unshift({ type: 'start', role: 'start', startFrame: 0, frames: START_CARD_FRAMES, captions: [], mouth: [] });
  if (cards) {
    scenes.push({ type: 'end', role: 'end', startFrame, frames: END_CARD_FRAMES, captions: [], mouth: [] });
    startFrame += END_CARD_FRAMES;
  }
  if (startFrame > MAX_SECONDS * FPS) throw new RenderError(`the video is ${startFrame / FPS} s; the limit is ${MAX_SECONDS} s`);
  const { wordmark, tokens } = storyboard.theme;
  return { fps: FPS, width: WIDTH, height: HEIGHT, theme: { wordmark, tokens }, chip: storyboard.chip ?? null, scenes, ...(cards && { cards }), ...(example && { example }), ...(document && { document }) };
}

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

function timing(narration, audio, index) {
  if (!narration) return { frames: UNNARRATED_FRAMES, captions: [], levels: [] };
  if (!(audio?.seconds > 0)) throw new RenderError(`scene ${index + 1}: no audio for the narration`);
  const spoken = Math.ceil(audio.seconds * FPS);
  return { frames: spoken + TAIL_FRAMES, captions: timedCaptions(narration, spoken), levels: audio.levels };
}

/** `audio` is {[scene index]: {seconds, levels}}; levels are one mouth opening per video frame. */
export function buildScenePlan(storyboard, audio) {
  let startFrame = 0;
  const scenes = storyboard.scenes.map(({ type, role, headline, body, narration, diagram }, index) => {
    const { frames, captions, levels } = timing(narration, audio[index], index);
    const mouth = Array.from({ length: frames }, (_, at) => levels[at] ?? 0);
    const scene = { type, role, headline, body, startFrame, frames, captions, mouth, ...(diagram && { diagram }) };
    startFrame += frames;
    return scene;
  });
  const { cards, example } = storyboard;
  if (cards) {
    scenes.push({ type: 'end', role: 'end', startFrame, frames: END_CARD_FRAMES, captions: [], mouth: [] });
    startFrame += END_CARD_FRAMES;
  }
  if (startFrame > MAX_SECONDS * FPS) throw new RenderError(`the video is ${startFrame / FPS} s; the limit is ${MAX_SECONDS} s`);
  const { wordmark, tokens } = storyboard.theme;
  return { fps: FPS, width: WIDTH, height: HEIGHT, theme: { wordmark, tokens }, chip: storyboard.chip ?? null, scenes, ...(cards && { cards }), ...(example && { example }) };
}

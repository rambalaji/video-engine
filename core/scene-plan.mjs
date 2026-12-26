/** Turns a draft, a brand and the speech timings into the plain plan a renderer draws. */
import { timedCaptions } from './captions.mjs';
import { drawnFrames, RenderError } from './draft.mjs';

export const FPS = 30;
export const WIDTH = 1080;
export const HEIGHT = 1920;
export const UNNARRATED_FRAMES = 90;
export const TAIL_FRAMES = 12;
export const MAX_SECONDS = 90;

const GROUP = 'group';
const GROUP_ROLES = 'hook,ache,reveal,close';
const GROUP_CLAIM = 'recurring_grouping';

function sceneType(draft, frames) {
  if (draft.diagram === undefined || draft.diagram === null) return 'card';
  if (draft.diagram !== GROUP) throw new RenderError(`unknown diagram ${JSON.stringify(draft.diagram)}`);
  if (frames.map((frame) => frame.role).join() !== GROUP_ROLES) throw new RenderError(`the group diagram needs frames ${GROUP_ROLES}`);
  if (!(draft.sentences ?? []).some((s) => s.kind === 'capability' && s.claim_id === GROUP_CLAIM)) {
    throw new RenderError(`the group diagram needs a capability sentence with claim_id ${GROUP_CLAIM}`);
  }
  if (frames.at(-1).body.trim()) throw new RenderError('the group diagram needs an empty close body');
  return GROUP;
}

function timing(narration, audio, index) {
  if (!narration) return { frames: UNNARRATED_FRAMES, captions: [], levels: [] };
  if (!(audio?.seconds > 0)) throw new RenderError(`frames[${index}]: no audio for the narration`);
  const spoken = Math.ceil(audio.seconds * FPS);
  return { frames: spoken + TAIL_FRAMES, captions: timedCaptions(narration, spoken), levels: audio.levels };
}

/** `audio` is {[frame index]: {seconds, levels}}; levels are one mouth opening per video frame. */
export function buildScenePlan(draft, brand, audio) {
  const drawn = drawnFrames(draft);
  const type = sceneType(draft, drawn);
  let startFrame = 0;
  const scenes = drawn.map(({ role, headline, body, narration }, index) => {
    const { frames, captions, levels } = timing(narration, audio[index], index);
    const mouth = Array.from({ length: frames }, (_, at) => levels[at] ?? 0);
    const scene = { type, role, headline, body, startFrame, frames, captions, mouth };
    startFrame += frames;
    return scene;
  });
  if (startFrame > MAX_SECONDS * FPS) throw new RenderError(`the video is ${startFrame / FPS} s; the limit is ${MAX_SECONDS} s`);
  // Invented example figures in a diagram are always labelled, whatever the draft says.
  const chip = draft.illustrative_chip || type === GROUP ? brand.chip_text : null;
  return { fps: FPS, width: WIDTH, height: HEIGHT, theme: { wordmark: brand.wordmark, tokens: brand.tokens }, chip, scenes };
}

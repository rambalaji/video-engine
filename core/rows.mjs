// Where the nine bill rows sit at each step. Positions are pure so any step can be drawn on its own.

export const ROW_BOX = { width: 904, height: 700 };
export const ROW_HEIGHT = 50;
export const ROW_SHARE = 0.86;
export const BADGE_HEIGHT = 56;
export const HEADER_HEIGHT = 50;
export const GROUP_BLOCK = 214;
// The heading is drawn this much shorter than its slot, leaving a gap above the first row.
export const HEADER_INSET = 4;
const ROW_PITCH = 54;
const SORT_PITCH = 68;
const SORT_GAP = 30;
const PILE_ORDER = [4, 0, 6, 1, 8, 3, 2, 7, 5];
const PILE_SHIFT = [0.9, 0.15, 0.65, 0, 1, 0.3, 0.8, 0.1, 0.55];

const ROWS = Array.from({ length: 9 }, (_, i) => ({ group: Math.floor(i / 3), index: i % 3 }));

// Cards, the brand beat and explain scenes leave the screen to the logo or the illustration.
const NO_MASCOT = ['start', 'end', 'brand', 'explain'];

export function mascotShown(scene) {
  return !scene.diagram && !NO_MASCOT.includes(scene.type);
}

export function rowLayout(step, progress, size) {
  const scale = size.height / ROW_BOX.height;
  const spare = size.width * (1 - ROW_SHARE);
  const pileTop = (order) => order * ((ROW_BOX.height - ROW_HEIGHT) / 8);
  const sortBlock = 3 * SORT_PITCH + SORT_GAP;
  const sortTop = (ROW_BOX.height - (2 * sortBlock + 2 * SORT_PITCH + ROW_HEIGHT)) / 2;
  const places = {
    above: (_, i) => [PILE_SHIFT[i] * spare, pileTop(PILE_ORDER.indexOf(i)) - ROW_BOX.height - ROW_HEIGHT],
    pile: (_, i) => [PILE_SHIFT[i] * spare, pileTop(PILE_ORDER.indexOf(i))],
    sort: ({ group, index }) => [spare / 2, sortTop + group * sortBlock + index * SORT_PITCH],
    groups: ({ group, index }) => [spare / 2, BADGE_HEIGHT + group * GROUP_BLOCK + HEADER_HEIGHT + index * ROW_PITCH],
  };
  const [from, to] = {
    pile: ['above', 'pile'], sort: ['pile', 'sort'], groups: ['sort', 'groups'], tags: ['groups', 'groups'],
  }[step];
  return ROWS.map((row, i) => {
    const [x0, y0] = places[from](row, i);
    const [x1, y1] = places[to](row, i);
    const mix = (a, b) => a * (1 - progress) + b * progress;
    const y = mix(y0, y1) * scale;
    // A falling row shows only once it reaches the box, so it never crosses the headline.
    return { ...row, x: mix(x0, x1), y, opacity: Math.min(1, Math.max(0, 1 + y / ROW_HEIGHT)) };
  });
}

// A heading fades in only once the group's first row has moved out from under it.
export function headerOpacity(step, progress, group, size) {
  if (step !== 'groups') return 1;
  const first = rowLayout(step, progress, size).find((row) => row.group === group && row.index === 0);
  const bottom = BADGE_HEIGHT + group * GROUP_BLOCK + HEADER_HEIGHT - HEADER_INSET;
  return Math.min(1, Math.max(0, (first.y - bottom) / HEADER_INSET));
}

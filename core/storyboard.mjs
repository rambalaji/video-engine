import { lstat, readFile } from 'node:fs/promises';
import path from 'node:path';

import { RenderError, ROLES } from './draft.mjs';

const TOKENS = [
  'canvas', 'textPrimary', 'textSecondary', 'accentGreen', 'accentBlue',
  'accentYellow', 'ambientGreen', 'ambientBlue', 'radiusFull',
];
const TYPES = ['card', 'group'];
const GROUP_ROLES = ROLES.filter((role) => role !== 'proof');
// Tokens are written into CSS, so each is matched whole against what it may be.
const COLOUR = /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\))$/i;
const LENGTH = /^\d+(\.\d+)?(px|%)$/;
const MASCOT_NAME = /^[a-z0-9][a-z0-9_-]*$/;

function check(ok, message) {
  if (!ok) throw new RenderError(`storyboard.json: ${message}`);
}

function keys(value, where, required, optional = []) {
  check(value !== null && typeof value === 'object' && !Array.isArray(value), `${where} must be an object`);
  for (const key of Object.keys(value)) {
    check(required.includes(key) || optional.includes(key), `${where} has an unknown field "${key}"`);
  }
  for (const key of required) check(Object.hasOwn(value, key), `${where} is missing "${key}"`);
}

function text(value, where, { empty = false } = {}) {
  check(typeof value === 'string', `${where} must be text`);
  check(empty || value.trim() !== '', `${where} is empty`);
  check(!value.includes('{{') && !value.includes('}}'), `${where} has an unfilled placeholder`);
}

export async function loadStoryboard(dir) {
  const file = path.join(dir, 'storyboard.json');
  let board;
  try {
    check((await lstat(file)).isFile(), 'must be a regular file');
    board = JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    if (error instanceof RenderError) throw error;
    throw new RenderError(`storyboard.json: cannot be read (${error.code ?? error.name})`);
  }

  keys(board, 'the storyboard', ['version', 'theme', 'scenes'], ['chip', 'mascot']);
  check(board.version === 1, 'version must be 1');

  keys(board.theme, 'theme', ['wordmark', 'voice', 'tokens']);
  text(board.theme.wordmark, 'theme.wordmark');
  keys(board.theme.voice, 'theme.voice', ['name', 'pitch']);
  text(board.theme.voice.name, 'theme.voice.name');
  check(Number.isFinite(board.theme.voice.pitch), 'theme.voice.pitch must be a number');
  keys(board.theme.tokens, 'theme.tokens', TOKENS);
  for (const token of TOKENS) {
    text(board.theme.tokens[token], `theme.tokens.${token}`);
    const [shape, wanted] = token === 'radiusFull' ? [LENGTH, 'a length in px or %'] : [COLOUR, 'a hex or rgb() colour'];
    check(shape.test(board.theme.tokens[token]), `theme.tokens.${token} must be ${wanted}`);
  }

  if (board.chip !== undefined) text(board.chip, 'chip');
  if (board.mascot !== undefined) {
    check(typeof board.mascot === 'string' && MASCOT_NAME.test(board.mascot), 'mascot must be a folder name');
  }

  check(Array.isArray(board.scenes) && board.scenes.length > 0, 'scenes must be a list with at least one scene');
  board.scenes.forEach((scene, index) => {
    const where = `scene ${index + 1}`;
    keys(scene, where, ['type', 'role', 'headline', 'body', 'narration']);
    check(TYPES.includes(scene.type), `${where} has an unknown type`);
    check(ROLES.includes(scene.role), `${where} has an unknown role`);
    text(scene.headline, `${where} headline`);
    text(scene.body, `${where} body`, { empty: true });
    text(scene.narration, `${where} narration`, { empty: true });
    if (scene.type === 'group') {
      check(GROUP_ROLES.includes(scene.role), `${where}: a group scene cannot have the role "${scene.role}"`);
      check(board.chip !== undefined, `${where}: a group scene needs a chip`);
    }
  });
  return board;
}

export function spokenLines(storyboard) {
  return storyboard.scenes
    .map((scene, index) => ({ index, text: scene.narration }))
    .filter((line) => line.text !== '');
}

import { lstat, readFile } from 'node:fs/promises';
import path from 'node:path';

import { RenderError, ROLES } from './draft.mjs';

const TOKENS = [
  'canvas', 'textPrimary', 'textSecondary', 'accentGreen', 'accentBlue',
  'accentYellow', 'ambientGreen', 'ambientBlue', 'radiusFull',
];
const TYPES = ['card', 'group', 'explain', 'brand'];
const GROUP_ROLES = ROLES.filter((role) => role !== 'proof');
// Tokens are written into CSS, so each is matched whole against what it may be.
const COLOUR = /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\))$/i;
const LENGTH = /^\d+(\.\d+)?(px|%)$/;
export const STEPS = ['pile', 'sort', 'groups', 'tags'];
export const ILLUSTRATIONS = ['pile', 'capture', 'scan', 'list'];
const FIELD_COUNT = 3;
const MIN_LIST_ROWS = 2;
const MAX_LIST_ROWS = 4;
const GROUP_COUNT = 3;
const MAX_TAGS = 3;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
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

function checkExample(example) {
  keys(example, 'example', ['groups', 'tags', 'badge']);
  check(
    Array.isArray(example.groups) && example.groups.length === GROUP_COUNT,
    `example.groups must be a list of ${GROUP_COUNT}`,
  );
  example.groups.forEach((group, index) => {
    const where = `example.groups[${index}]`;
    const fields = ['label', 'count', 'name', 'amount'];
    keys(group, where, fields);
    for (const field of fields) text(group[field], `${where}.${field}`);
  });
  check(
    Array.isArray(example.tags) && example.tags.length >= 1 && example.tags.length <= MAX_TAGS,
    `example.tags must be a list of 1 to ${MAX_TAGS}`,
  );
  example.tags.forEach((tag, index) => text(tag, `example.tags[${index}]`));
  text(example.badge, 'example.badge');
}

function checkDocument(document) {
  keys(document, 'document', ['receipt', 'fields', 'list']);
  // The total is optional, as a pair: without it the receipt's total line is drawn as bars, with no figure.
  keys(document.receipt, 'document.receipt', ['title'], ['totalLabel', 'totalValue']);
  const { receipt } = document;
  check((receipt.totalLabel === undefined) === (receipt.totalValue === undefined), 'document.receipt needs both totalLabel and totalValue, or neither');
  for (const field of ['title', 'totalLabel', 'totalValue']) {
    if (field === 'title' || receipt[field] !== undefined) text(receipt[field], `document.receipt.${field}`);
  }
  check(
    Array.isArray(document.fields) && document.fields.length === FIELD_COUNT,
    `document.fields must be a list of ${FIELD_COUNT}`,
  );
  document.fields.forEach((field, index) => {
    keys(field, `document.fields[${index}]`, ['label', 'value']);
    text(field.label, `document.fields[${index}].label`);
    text(field.value, `document.fields[${index}].value`);
  });
  keys(document.list, 'document.list', ['title', 'rows']);
  text(document.list.title, 'document.list.title');
  const { rows } = document.list;
  check(
    Array.isArray(rows) && rows.length >= MIN_LIST_ROWS && rows.length <= MAX_LIST_ROWS,
    `document.list.rows must be a list of ${MIN_LIST_ROWS} to ${MAX_LIST_ROWS}`,
  );
  rows.forEach((row, index) => {
    keys(row, `document.list.rows[${index}]`, ['name', 'tag']);
    text(row.name, `document.list.rows[${index}].name`);
    text(row.tag, `document.list.rows[${index}].tag`);
  });
}

async function checkPng(name, field, dir) {
  text(name, field);
  const refusal = `${field} must be the file name of a PNG next to storyboard.json`;
  check(path.basename(name) === name, refusal);
  const file = path.join(dir, name);
  const info = await lstat(file).catch(() => null);
  check(info?.isFile(), refusal);
  const head = (await readFile(file)).subarray(0, PNG_SIGNATURE.length);
  check(head.equals(PNG_SIGNATURE), refusal);
}

async function checkCards(cards, dir) {
  keys(cards, 'cards', ['logo', 'endLine'], ['start', 'wordmark']);
  text(cards.endLine, 'cards.endLine');
  await checkPng(cards.logo, 'cards.logo', dir);
  if (cards.wordmark !== undefined) await checkPng(cards.wordmark, 'cards.wordmark', dir);
  if (cards.start !== undefined) check(typeof cards.start === 'boolean', 'cards.start must be true or false');
}

/** Words an explain or brand scene may carry: one headline and its narration, or none at all. */
function checkSceneWords(scene, where) {
  if (scene.type === 'brand') {
    for (const field of ['headline', 'body', 'narration']) {
      check(scene[field] === '', `${where}: a brand scene shows the logo only, so ${field} must be empty`);
    }
    return;
  }
  text(scene.headline, `${where} headline`);
  text(scene.body, `${where} body`, { empty: true });
  text(scene.narration, `${where} narration`, { empty: true });
  if (scene.type === 'explain') check(scene.body === '', `${where}: an explain scene shows one headline, so body must be empty`);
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

  keys(board, 'the storyboard', ['version', 'theme', 'scenes'], ['chip', 'mascot', 'example', 'cards', 'document']);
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

  if (board.example !== undefined) checkExample(board.example);
  if (board.cards !== undefined) await checkCards(board.cards, dir);
  if (board.document !== undefined) checkDocument(board.document);
  check(Array.isArray(board.scenes) && board.scenes.length > 0, 'scenes must be a list with at least one scene');
  board.scenes.forEach((scene, index) => {
    const where = `scene ${index + 1}`;
    keys(scene, where, ['type', 'role', 'headline', 'body', 'narration'], ['diagram', 'illustration']);
    check(TYPES.includes(scene.type), `${where} has an unknown type`);
    check(ROLES.includes(scene.role), `${where} has an unknown role`);
    checkSceneWords(scene, where);
    if (scene.type === 'explain') {
      check(ILLUSTRATIONS.includes(scene.illustration), `${where}: an explain scene needs an illustration: ${ILLUSTRATIONS.join(', ')}`);
      check(board.document !== undefined, `${where}: an explain scene needs a document`);
      check(board.chip !== undefined, `${where}: an explain scene needs a chip`);
    } else {
      check(scene.illustration === undefined, `${where}: illustration is only for explain scenes`);
    }
    if (scene.type === 'brand') check(board.cards !== undefined, `${where}: a brand scene needs cards with a logo`);
    if (scene.diagram !== undefined) {
      check(scene.type === 'group', `${where}: diagram is only for group scenes`);
      check(STEPS.includes(scene.diagram), `${where} has an unknown diagram step`);
      check(board.example !== undefined, `${where}: a diagram needs an example`);
    }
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

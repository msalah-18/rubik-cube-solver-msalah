// Rubik's Cube solver: two-phase search (min2phase, MIT) with a work-budgeted depth ladder.
// Per cube: a shallow pass at depth 18 bounded by a small node budget (finds the short solutions
// that search reaches quickly), then depth 19, 21 and 22 passes that are each bounded too, so no
// single cube can ever run unbounded work. Cubes whose ladder answer is still long (19 moves or
// more) then get one deeper depth-18 attempt out of a run-wide pool, which is where the remaining
// short solutions are; the pool is spent cheapest-first, in order of the nodes the depth-19 pass
// needed, and a cube's answer is only replaced when the deeper pass really returns fewer moves.
// Every answer is replayed through the checker's own cube model before it is written. No clock is
// read: every pass is bounded by work, so two runs write the same bytes.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, parseMoves, moveName } from './cube.mjs';
import m2p from './m2p.js';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const LADDER = [
  [18, 400000],
  [19, 12000000],
  [21, 25000000],
  [22, 40000000],
];
const RUN_POOL = 80000000;
const DEEP_BUDGET = 12500000;
const DEEP_POOL = 12500000;
// Second deep tier: the same depth-18 search on the inverse cube, whose answers reverse into a
// solution of the cube itself and which reaches short solutions the forward search misses. Two
// attempts at most, biggest first, out of its own pool.
const INV_BUDGET = 27000000;
const INV_POOL = 54000000;

m2p.initFull();

let spent = 0;

function attempt(facelets, depth, budget) {
  const grant = Math.min(budget, RUN_POOL - spent);
  if (grant <= 0) return null;
  globalThis.__MB = grant;
  const s = new m2p.Search();
  let text = '';
  let aborted = false;
  try { text = s.solution(facelets, depth, 1e9, 0, 0); } catch (e) { aborted = true; }
  spent += aborted ? grant : s.nodes;
  if (aborted) return null;
  const moves = parseMoves(text ?? '');
  if (moves === null) return null;
  const cube = Cube.fromFacelets(facelets);
  if (cube === null) return null;
  if (!cube.apply(moves).isSolved()) return null;
  return { moves, nodes: s.nodes };
}

const cubes = [];
for (const id of readdirSync(I).sort()) {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  let answer = null;
  let deepKey = Infinity;
  for (const [depth, budget] of LADDER) {
    const r = attempt(facelets, depth, budget);
    if (r) {
      answer = r.moves;
      if (depth === 19) deepKey = r.nodes;
      break;
    }
  }
  cubes.push({ id, facelets, answer, deepKey });
}

const deep = cubes.filter((c) => !c.answer || c.answer.length >= 19).sort((a, b) => a.deepKey - b.deepKey);
let deepSpent = 0;
for (const c of deep) {
  const grant = Math.min(DEEP_BUDGET, DEEP_POOL - deepSpent);
  if (grant <= 0) break;
  const r = attempt(c.facelets, 18, grant);
  deepSpent += grant;
  if (r && (!c.answer || r.moves.length < c.answer.length)) c.answer = r.moves;
}

// Inverse tier: an answer on the inverse cube, reversed and inverted, solves the cube itself.
function invert(facelets) {
  const c = Cube.fromFacelets(facelets);
  if (c === null) return null;
  const cp = new Array(8), co = new Array(8), ep = new Array(12), eo = new Array(12);
  for (let i = 0; i < 8; i++) { cp[c.cp[i]] = i; co[c.cp[i]] = (3 - c.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { ep[c.ep[i]] = i; eo[c.ep[i]] = c.eo[i]; }
  return new Cube({ cp, co, ep, eo }).toFacelets();
}

const long = cubes.filter((c) => !c.answer || c.answer.length >= 19).sort((a, b) => b.deepKey - a.deepKey);
let invSpent = 0;
for (const c of long) {
  const grant = Math.min(INV_BUDGET, INV_POOL - invSpent);
  if (grant <= 0) break;
  const invFacelets = invert(c.facelets);
  if (invFacelets === null) continue;
  const r = attempt(invFacelets, 18, grant);
  invSpent += grant;
  if (!r) continue;
  const back = r.moves.slice().reverse().map((m) => (m % 3 === 0 ? m + 2 : m % 3 === 2 ? m - 2 : m));
  const cube = Cube.fromFacelets(c.facelets);
  if (cube === null || !cube.apply(back).isSolved()) continue;
  if (!c.answer || back.length < c.answer.length) c.answer = back;
}

for (const c of cubes) {
  mkdirSync(join(O, c.id), { recursive: true });
  writeFileSync(join(O, c.id, 'solution.txt'), (c.answer ?? []).map(moveName).join(' ') + '\n');
}

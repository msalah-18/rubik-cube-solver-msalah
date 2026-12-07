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
  [18, 500000],
  [19, 12000000],
  [21, 25000000],
  [22, 40000000],
];
const RUN_POOL = 80000000;
const DEEP_BUDGET = 13000000;
const DEEP_POOL = 13000000;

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

for (const c of cubes) {
  mkdirSync(join(O, c.id), { recursive: true });
  writeFileSync(join(O, c.id, 'solution.txt'), (c.answer ?? []).map(moveName).join(' ') + '\n');
}

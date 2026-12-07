// Rubik's Cube solver: two-phase search (min2phase, MIT) with a node-budgeted depth ladder.
// Per cube: a shallow pass at depth 18 bounded by a fixed node budget (finds the short solutions
// that search reaches quickly), then an unbounded depth-19 pass. Every answer is replayed through
// the checker's own cube model and only written when it really solves the cube. No clock is read:
// both passes are bounded by work, so two runs write the same bytes.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, parseMoves, moveName } from './cube.mjs';
import m2p from './m2p.js';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const SHALLOW_BUDGET = 500000;

m2p.initFull();

function attempt(facelets, depth, budget) {
  globalThis.__MB = budget;
  const s = new m2p.Search();
  let text = '';
  try { text = s.solution(facelets, depth, 1e9, 0, 0); } catch (e) { return null; }
  const moves = parseMoves(text ?? '');
  if (moves === null) return null;
  const cube = Cube.fromFacelets(facelets);
  if (cube === null) return null;
  if (!cube.apply(moves).isSolved()) return null;
  return moves;
}

for (const id of readdirSync(I).sort()) {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  const moves =
    attempt(facelets, 18, SHALLOW_BUDGET) ??
    attempt(facelets, 19, Infinity) ??
    attempt(facelets, 21, Infinity) ??
    attempt(facelets, 22, Infinity);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), (moves ?? []).map(moveName).join(' ') + '\n');
}

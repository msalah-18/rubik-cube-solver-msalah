// Rubik's Cube solver: two-phase search (min2phase, MIT) with a depth ladder.
// For each cube: solve at depth 19 (the first depth that succeeds on every practice cube),
// validate with the checker's own cube model, fall back to 21 when a result does not verify.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, parseMoves, moveName } from './cube.mjs';
import m2p from './m2p.js';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

m2p.initFull();

function attempt(facelets, depth) {
  const s = new m2p.Search();
  let text = '';
  try { text = s.solution(facelets, depth, 1e8, 0, 0); } catch (e) { text = ''; }
  const moves = parseMoves(text ?? '');
  if (moves === null) return null;
  const cube = Cube.fromFacelets(facelets);
  if (cube === null) return null;
  if (!cube.apply(moves).isSolved()) return null;
  return moves;
}

for (const id of readdirSync(I).sort()) {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  let moves = attempt(facelets, 19) ?? attempt(facelets, 21) ?? attempt(facelets, 22);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), (moves ?? []).map(moveName).join(' ') + '\n');
}

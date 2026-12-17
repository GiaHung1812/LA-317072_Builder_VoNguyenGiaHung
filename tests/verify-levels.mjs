/**
 * Automated Unit Tests + Level Verification CLI (Node.js)
 * Run: node tests/verify-levels.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

import {
  applyMove,
  checkCarPath,
  createLevelState,
  insertIntoTray,
} from '../src/core/rules.js';
import {
  analyzeLevel,
  solveLevel,
  validateLevel,
} from '../src/core/solver.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const levelsPath = path.resolve(__dirname, '../data/levels.json');

let passedTests = 0;
function test(name, fn) {
  try {
    fn();
    passedTests++;
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    console.error(`  [FAIL] ${name}`);
    console.error(`         ${err.message}`);
    process.exitCode = 1;
  }
}

console.log('=== 1. Core Rules & Solver Unit Tests ===');

test('Tray groups matching colors and clears triples immediately', () => {
  let r1 = insertIntoTray([], 'red');
  assert.deepEqual(r1.tray, ['red']);
  let r2 = insertIntoTray(r1.tray, 'blue');
  assert.deepEqual(r2.tray, ['red', 'blue']);
  let r3 = insertIntoTray(r2.tray, 'red');
  assert.deepEqual(r3.tray, ['red', 'red', 'blue']);
  let r4 = insertIntoTray(r3.tray, 'red');
  assert.equal(r4.matched, true);
  assert.equal(r4.matchedColor, 'red');
  assert.deepEqual(r4.tray, ['blue']);
});

test('7th car completing a triple does NOT trigger tray_full loss', () => {
  const miniLevel = {
    id: 99,
    name: 'Edge Case 7th Match',
    rows: 4,
    cols: 6,
    traySize: 7,
    cars: [
      { id: 'r1', row: 0, col: 0, dir: 'U', length: 2, color: 'red' },
      { id: 'b1', row: 0, col: 1, dir: 'U', length: 2, color: 'blue' },
      { id: 'y1', row: 0, col: 2, dir: 'U', length: 2, color: 'yellow' },
      { id: 'g1', row: 0, col: 3, dir: 'U', length: 2, color: 'green' },
      { id: 'p1', row: 0, col: 4, dir: 'U', length: 2, color: 'purple' },
      { id: 'r2', row: 0, col: 5, dir: 'U', length: 2, color: 'red' },
      { id: 'r3', row: 2, col: 0, dir: 'D', length: 2, color: 'red' },
      { id: 'b2', row: 2, col: 1, dir: 'D', length: 2, color: 'blue' },
      { id: 'b3', row: 2, col: 2, dir: 'D', length: 2, color: 'blue' },
      { id: 'y2', row: 2, col: 3, dir: 'D', length: 2, color: 'yellow' },
      { id: 'y3', row: 2, col: 4, dir: 'D', length: 2, color: 'yellow' },
      { id: 'g2', row: 2, col: 5, dir: 'D', length: 2, color: 'green' },
    ],
  };
  const state = createLevelState(miniLevel);
  for (const id of ['r1', 'b1', 'y1', 'g1', 'p1', 'r2']) {
    const res = applyMove(state, id);
    assert.equal(res.ok, true);
  }
  assert.equal(state.tray.length, 6);
  assert.equal(state.status, 'playing');

  // 7th car is the 3rd red -> clears to 4 items -> still playing!
  const res7 = applyMove(state, 'r3');
  assert.equal(res7.ok, true);
  assert.equal(res7.trayResult.matched, true);
  assert.equal(state.tray.length, 4);
  assert.equal(state.status, 'playing');
});

test('Validator detects overlapping cars and non-multiple-of-3 colors', () => {
  const badLevel = {
    id: 100,
    rows: 4,
    cols: 4,
    cars: [
      { id: 'a', row: 0, col: 0, dir: 'R', length: 2, color: 'red' },
      { id: 'b', row: 0, col: 1, dir: 'D', length: 2, color: 'red' },
    ],
  };
  const v = validateLevel(badLevel);
  assert.equal(v.valid, false);
  assert.ok(v.errors.some((e) => e.includes('đè lên')));
  assert.ok(v.errors.some((e) => e.includes('không chia hết cho 3')));
});

test('Solver detects deadlock (mutually blocking cars) as unsolvable', () => {
  const deadlocked = {
    id: 101,
    rows: 4,
    cols: 4,
    cars: [
      { id: 'a', row: 0, col: 0, dir: 'R', length: 2, color: 'red' },
      { id: 'b', row: 0, col: 2, dir: 'D', length: 2, color: 'red' },
      { id: 'c', row: 2, col: 1, dir: 'L', length: 2, color: 'red' },
      { id: 'd', row: 1, col: 0, dir: 'U', length: 2, color: 'blue' },
      { id: 'e', row: 3, col: 0, dir: 'R', length: 2, color: 'blue' },
      { id: 'f', row: 3, col: 2, dir: 'L', length: 2, color: 'blue' },
    ],
  };
  const s = solveLevel(deadlocked);
  assert.equal(s.valid, true);
  assert.equal(s.solvable, false);
});

test('Mystery car stays hidden while blocked and reveals immediately when unblocked', () => {
  const level = {
    id: 102,
    rows: 4,
    cols: 4,
    cars: [
      { id: 'front', row: 0, col: 1, dir: 'U', length: 2, color: 'red' },
      { id: 'back',  row: 2, col: 1, dir: 'U', length: 2, color: 'blue', mystery: true },
    ],
  };
  const state = createLevelState(level);
  const backCar = state.cars.find((c) => c.id === 'back');
  assert.equal(backCar.revealed, false);
  assert.equal(checkCarPath(state, 'back').canExit, false);

  const res = applyMove(state, 'front');
  assert.equal(res.ok, true);
  assert.deepEqual(res.revealedIds, ['back']);
  assert.equal(backCar.revealed, true);
});

console.log('\n=== 2. Data-Driven Levels Verification (data/levels.json) ===');

const raw = JSON.parse(fs.readFileSync(levelsPath, 'utf8'));
assert.ok(Array.isArray(raw.levels) && raw.levels.length >= 5, 'Expected at least 5 levels in data/levels.json');

const summaryRows = [];

for (const level of raw.levels) {
  const analysis = analyzeLevel(level, { trials: 300 });
  test(`Level ${level.id} (${level.name}) is statically valid`, () => {
    if (!analysis.validation.valid) {
      throw new Error(analysis.validation.errors.join(' | '));
    }
  });

  test(`Level ${level.id} (${level.name}) is 100% solvable`, () => {
    assert.equal(analysis.solvable, true, `Unsolvable! Reason: ${analysis.reason || 'search exhausted'}`);
  });

  // Verify the solver's solutionPath actually wins when replayed step-by-step
  if (analysis.solvable) {
    test(`Level ${level.id} solutionPath replays to WON cleanly`, () => {
      const state = createLevelState(level);
      for (const moveId of analysis.solutionPath) {
        const res = applyMove(state, moveId);
        assert.equal(res.ok, true, `Move ${moveId} failed during replay!`);
      }
      assert.equal(state.status, 'won');
    });
  }

  summaryRows.push({
    Level: level.id,
    Grid: `${level.rows}x${level.cols}`,
    Cars: analysis.validation.stats?.totalCars ?? 0,
    Colors: analysis.validation.stats?.colors ?? 0,
    Tunnels: (level.tunnels || []).length,
    Mystery: analysis.validation.stats?.mysteryCars ?? 0,
    Solvable: analysis.solvable ? 'YES' : 'NO',
    MinMoves: analysis.minMoves ?? '-',
    MinPeakTray: analysis.minPeakTray !== null ? `${analysis.minPeakTray}/${level.traySize || 7}` : '-',
    RandWinPct: analysis.difficulty ? `${analysis.difficulty.randomWinRate}%` : '-',
    States: analysis.statesExplored,
    TimeMs: `${analysis.timeMs}ms`,
  });
}

console.log('\n=== 3. Level Difficulty & Solver Analytics Table ===');
console.table(summaryRows);
console.log(`Total tests passed: ${passedTests}`);

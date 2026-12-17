/**
 * Level Validator, State-Space Solver, and Difficulty Analyzer for Car Match.
 * Shares rules 100% with src/core/rules.js.
 *
 * Capabilities:
 * 1. Static validation: bounds, cell overlaps, valid directions, tunnel footprints, color counts % 3 === 0.
 * 2. Exact solvability & optimal min-peak-tray search using Dijkstra/Best-First Search with canonical tray states.
 * 3. Deterministic Monte Carlo difficulty estimation (Random Play Win Rate %).
 */

import {
  COLOR_PALETTE,
  DEFAULT_TRAY_SIZE,
  VALID_DIRS,
  applyMove,
  cloneState,
  countTotalCarsInLevel,
  createLevelState,
  getCarCells,
  getMovableCarIds,
  getTunnelSpawnAnchor,
} from './rules.js';

/**
 * Lightweight binary Min-Heap for Best-First / Dijkstra state search.
 */
class MinHeap {
  constructor(compareFn) {
    this.data = [];
    this.compare = compareFn;
  }

  get size() {
    return this.data.length;
  }

  push(item) {
    this.data.push(item);
    this._siftUp(this.data.length - 1);
  }

  pop() {
    if (this.data.length === 0) return null;
    const top = this.data[0];
    const last = this.data.pop();
    if (this.data.length > 0) {
      this.data[0] = last;
      this._siftDown(0);
    }
    return top;
  }

  _siftUp(idx) {
    while (idx > 0) {
      const parent = (idx - 1) >> 1;
      if (this.compare(this.data[idx], this.data[parent]) < 0) {
        [this.data[idx], this.data[parent]] = [this.data[parent], this.data[idx]];
        idx = parent;
      } else {
        break;
      }
    }
  }

  _siftDown(idx) {
    const n = this.data.length;
    while (true) {
      let smallest = idx;
      const left = idx * 2 + 1;
      const right = idx * 2 + 2;
      if (left < n && this.compare(this.data[left], this.data[smallest]) < 0) {
        smallest = left;
      }
      if (right < n && this.compare(this.data[right], this.data[smallest]) < 0) {
        smallest = right;
      }
      if (smallest !== idx) {
        [this.data[idx], this.data[smallest]] = [this.data[smallest], this.data[idx]];
        idx = smallest;
      } else {
        break;
      }
    }
  }
}

/**
 * Performs comprehensive static validation on a level JSON definition.
 */
export function validateLevel(level) {
  const errors = [];
  const warnings = [];

  if (!level || typeof level !== 'object') {
    return { valid: false, errors: ['Dữ liệu màn không phải object JSON hợp lệ.'], warnings, stats: null };
  }

  const rows = Number(level.rows);
  const cols = Number(level.cols);
  const traySize = Number(level.traySize ?? DEFAULT_TRAY_SIZE);

  if (!Number.isInteger(rows) || rows < 3 || rows > 16) {
    errors.push(`rows không hợp lệ (${level.rows}). Cần số nguyên trong [3..16].`);
  }
  if (!Number.isInteger(cols) || cols < 3 || cols > 16) {
    errors.push(`cols không hợp lệ (${level.cols}). Cần số nguyên trong [3..16].`);
  }
  if (!Number.isInteger(traySize) || traySize < 3 || traySize > 12) {
    errors.push(`traySize không hợp lệ (${traySize}). Cần số nguyên trong [3..12].`);
  }

  const cars = Array.isArray(level.cars) ? level.cars : [];
  const obstacles = Array.isArray(level.obstacles) ? level.obstacles : [];
  const tunnels = Array.isArray(level.tunnels) ? level.tunnels : [];

  if (cars.length === 0 && tunnels.length === 0) {
    errors.push('Màn chơi không có xe nào.');
  }

  const occupied = new Map();
  const cellKey = (r, c) => `${r},${c}`;
  const inBounds = (r, c) => r >= 0 && r < rows && c >= 0 && c < cols;

  // 1. Validate obstacles
  obstacles.forEach((obs, idx) => {
    const label = obs.id || `obs_${idx + 1}`;
    if (!inBounds(obs.row, obs.col)) {
      errors.push(`Vật cản ${label} nằm ngoài lưới (${obs.row}, ${obs.col}).`);
      return;
    }
    const key = cellKey(obs.row, obs.col);
    if (occupied.has(key)) {
      errors.push(`Vật cản ${label} đè lên ${occupied.get(key)} tại (${obs.row}, ${obs.col}).`);
    } else {
      occupied.set(key, `obstacle:${label}`);
    }
  });

  // 2. Validate tunnels
  const colorCounts = {};
  let tunnelCars = 0;
  let mysteryCars = 0;
  const tunnelIds = new Set();

  tunnels.forEach((t, idx) => {
    const tid = t.id || `tunnel_${idx + 1}`;
    if (tunnelIds.has(tid)) {
      errors.push(`Trùng tunnel id "${tid}".`);
    }
    tunnelIds.add(tid);

    if (!VALID_DIRS.has(t.dir)) {
      errors.push(`Hầm ${tid} có hướng không hợp lệ "${t.dir}".`);
    }
    if (!inBounds(t.row, t.col)) {
      errors.push(`Hầm ${tid} nằm ngoài lưới (${t.row}, ${t.col}).`);
    } else {
      const key = cellKey(t.row, t.col);
      if (occupied.has(key)) {
        errors.push(`Hầm ${tid} đè lên ${occupied.get(key)} tại (${t.row}, ${t.col}).`);
      } else {
        occupied.set(key, `tunnel:${tid}`);
      }
    }

    const queue = Array.isArray(t.queue) ? t.queue : [];
    if (queue.length === 0) {
      warnings.push(`Hầm ${tid} không có xe nào trong hàng chờ (queue rỗng).`);
    }

    queue.forEach((qCar, qIdx) => {
      const len = qCar.length || 2;
      if (!COLOR_PALETTE[qCar.color]) {
        errors.push(`Xe #${qIdx + 1} trong hầm ${tid} có màu chưa hỗ trợ "${qCar.color}".`);
      }
      colorCounts[qCar.color] = (colorCounts[qCar.color] || 0) + 1;
      tunnelCars++;
      if (qCar.mystery) mysteryCars++;

      if (VALID_DIRS.has(t.dir)) {
        const anchor = getTunnelSpawnAnchor(t, len);
        const spawnCells = getCarCells({ row: anchor.row, col: anchor.col, dir: t.dir, length: len });
        for (const sc of spawnCells) {
          if (!inBounds(sc.row, sc.col)) {
            errors.push(`Vùng xuất xe của hầm ${tid} (dài ${len}) vượt ra ngoài lưới tại (${sc.row}, ${sc.col}).`);
            break;
          }
          const occ = occupied.get(cellKey(sc.row, sc.col));
          if (occ && (occ.startsWith('obstacle:') || occ.startsWith('tunnel:'))) {
            errors.push(`Vùng xuất xe của hầm ${tid} bị chắn cố định bởi ${occ} tại (${sc.row}, ${sc.col}).`);
            break;
          }
        }
      }
    });
  });

  // 3. Validate board cars
  const carIds = new Set();
  cars.forEach((car, idx) => {
    const cid = car.id || `car_${idx + 1}`;
    if (carIds.has(cid)) {
      errors.push(`Trùng car id "${cid}".`);
    }
    carIds.add(cid);

    if (!VALID_DIRS.has(car.dir)) {
      errors.push(`Xe ${cid} có hướng không hợp lệ "${car.dir}".`);
    }
    const len = car.length || 2;
    if (!Number.isInteger(len) || len < 1 || len > 4) {
      errors.push(`Xe ${cid} có độ dài không hợp lệ (${len}).`);
    }
    if (!COLOR_PALETTE[car.color]) {
      errors.push(`Xe ${cid} có màu chưa hỗ trợ "${car.color}".`);
    }
    colorCounts[car.color] = (colorCounts[car.color] || 0) + 1;
    if (car.mystery) mysteryCars++;

    const cells = getCarCells(car);
    for (const cell of cells) {
      if (!inBounds(cell.row, cell.col)) {
        errors.push(`Xe ${cid} nằm ngoài lưới tại (${cell.row}, ${cell.col}).`);
        continue;
      }
      const key = cellKey(cell.row, cell.col);
      if (occupied.has(key)) {
        errors.push(`Xe ${cid} đè lên ${occupied.get(key)} tại (${cell.row}, ${cell.col}).`);
      } else {
        occupied.set(key, `car:${cid}`);
      }
    }
  });

  // 4. Verify color counts are multiples of 3
  for (const [color, count] of Object.entries(colorCounts)) {
    if (count % 3 !== 0) {
      errors.push(`Màu "${color}" có ${count} xe (không chia hết cho 3 → không thể ghép hết).`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    stats: {
      totalCars: countTotalCarsInLevel(level),
      boardCars: cars.length,
      tunnelCars,
      mysteryCars,
      obstacles: obstacles.length,
      colors: Object.keys(colorCounts).length,
      colorCounts,
      traySize,
    },
  };
}

/**
 * Canonical state key for deduplication in Solver.
 * Tray order does not affect future matchability, so we sort the tray multiset.
 */
function getCanonicalKey(state) {
  const activeIds = [];
  for (const c of state.cars) {
    if (!c.removed) activeIds.push(c.id);
  }
  activeIds.sort();

  const tunnelProgress = state.tunnels.map((t) => t.spawnedCount).join(',');
  const sortedTray = state.tray.slice().sort().join(',');
  return `${activeIds.join(',')}|${tunnelProgress}|${sortedTray}`;
}

/**
 * Solves a level using Best-First / Dijkstra search over canonical states.
 * Guarantees finding a solution with the MINIMUM possible peak tray occupancy (minPeakTray)
 * and exact move sequence (solutionPath).
 */
export function solveLevel(level, options = {}) {
  const maxStates = options.maxStates ?? 60000;
  const startTime = typeof performance !== 'undefined' ? performance.now() : Date.now();

  const validation = validateLevel(level);
  if (!validation.valid) {
    return {
      valid: false,
      solvable: false,
      validation,
      minMoves: null,
      minPeakTray: null,
      statesExplored: 0,
      timeMs: 0,
      solutionPath: [],
      truncated: false,
    };
  }

  const initialState = createLevelState(level);
  const totalCars = countTotalCarsInLevel(level);

  if (initialState.status === 'won') {
    return {
      valid: true,
      solvable: true,
      validation,
      minMoves: 0,
      minPeakTray: 0,
      statesExplored: 1,
      timeMs: 0,
      solutionPath: [],
      truncated: false,
    };
  }

  if (initialState.status === 'lost') {
    return {
      valid: true,
      solvable: false,
      validation,
      minMoves: null,
      minPeakTray: null,
      statesExplored: 1,
      timeMs: 0,
      solutionPath: [],
      truncated: false,
      reason: initialState.loseReason,
    };
  }

  // Priority: minimize peakTray first (guarantees exact minPeakTray!),
  // then prefer smaller current tray (encourages completing triples quickly),
  // then prefer fewer remaining moves (deep progress toward win).
  const heap = new MinHeap((a, b) => {
    if (a.peakTray !== b.peakTray) return a.peakTray - b.peakTray;
    if (a.trayLen !== b.trayLen) return a.trayLen - b.trayLen;
    return a.remaining - b.remaining;
  });

  const bestPeakForKey = new Map();
  const rootKey = getCanonicalKey(initialState);
  bestPeakForKey.set(rootKey, 0);

  heap.push({
    state: initialState,
    peakTray: 0,
    trayLen: 0,
    remaining: totalCars,
    path: [],
  });

  let statesExplored = 0;

  while (heap.size > 0 && statesExplored < maxStates) {
    const node = heap.pop();
    const key = getCanonicalKey(node.state);
    if (node.peakTray > (bestPeakForKey.get(key) ?? Infinity)) {
      continue;
    }

    statesExplored++;

    const movableIds = getMovableCarIds(node.state);
    for (const carId of movableIds) {
      const next = cloneState(node.state);
      const res = applyMove(next, carId);
      if (!res.ok) continue;

      // Peak tray measures slots used right when the car lands (before any match-3 pops)
      // because if the 7th slot completes a match-3, the player genuinely needed 7 slots!
      const trayBeforeClear = res.trayResult.matched
        ? next.tray.length + 3
        : next.tray.length;
      const nextPeak = Math.max(node.peakTray, trayBeforeClear);

      if (next.status === 'won') {
        const endTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
        return {
          valid: true,
          solvable: true,
          validation,
          minMoves: node.path.length + 1,
          minPeakTray: nextPeak,
          statesExplored,
          timeMs: Number((endTime - startTime).toFixed(2)),
          solutionPath: [...node.path, carId],
          truncated: false,
        };
      }

      if (next.status === 'lost') {
        continue;
      }

      const nextKey = getCanonicalKey(next);
      const prevBest = bestPeakForKey.get(nextKey);
      if (prevBest === undefined || nextPeak < prevBest) {
        bestPeakForKey.set(nextKey, nextPeak);
        heap.push({
          state: next,
          peakTray: nextPeak,
          trayLen: next.tray.length,
          remaining: totalCars - (node.path.length + 1),
          path: [...node.path, carId],
        });
      }
    }
  }

  const endTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    valid: true,
    solvable: false,
    validation,
    minMoves: null,
    minPeakTray: null,
    statesExplored,
    timeMs: Number((endTime - startTime).toFixed(2)),
    solutionPath: [],
    truncated: statesExplored >= maxStates,
  };
}

/**
 * Deterministic PRNG (Mulberry32) so difficulty analytics are reproducible across runs.
 */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Estimates practical player difficulty via Monte Carlo random legal playouts.
 * High randomWinRate (~100%) = intuitive onboarding level.
 * Low randomWinRate (~5-20%) with solvable=true = genuinely challenging strategic puzzle!
 */
export function estimateDifficulty(level, trials = 200, seed = 20261218) {
  const rand = mulberry32(seed);
  let wins = 0;
  let totalMoves = 0;

  for (let i = 0; i < trials; i++) {
    const state = createLevelState(level);
    while (state.status === 'playing') {
      const movable = getMovableCarIds(state);
      if (movable.length === 0) break;
      const pick = movable[Math.floor(rand() * movable.length)];
      applyMove(state, pick);
    }
    if (state.status === 'won') wins++;
    totalMoves += state.moves;
  }

  return {
    trials,
    wins,
    randomWinRate: Number(((wins / trials) * 100).toFixed(1)),
    avgMovesReached: Number((totalMoves / trials).toFixed(1)),
  };
}

/**
 * Convenience helper to run validation + solver + difficulty estimate in one call.
 */
export function analyzeLevel(level, options = {}) {
  const solve = solveLevel(level, options);
  const difficulty = solve.valid ? estimateDifficulty(level, options.trials ?? 200) : null;
  return {
    ...solve,
    difficulty,
  };
}

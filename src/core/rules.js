/**
 * Shared deterministic rules for Car Match - Traffic Puzzle.
 * Used identically by both the browser game runtime and the automated Solver/Validator
 * so simulation results always match actual gameplay.
 */

export const DIR_VECTORS = Object.freeze({
  U: { dr: -1, dc: 0 },
  D: { dr: 1, dc: 0 },
  L: { dr: 0, dc: -1 },
  R: { dr: 0, dc: 1 },
});

export const VALID_DIRS = new Set(['U', 'D', 'L', 'R']);

export const DEFAULT_TRAY_SIZE = 7;

export const COLOR_PALETTE = Object.freeze({
  red:    { fill: '#f43f5e', dark: '#9f1239', light: '#fda4af', roof: '#fb7185', label: 'Đỏ',         symbol: 'circle' },
  blue:   { fill: '#3b82f6', dark: '#1d4ed8', light: '#93c5fd', roof: '#60a5fa', label: 'Xanh dương', symbol: 'square' },
  yellow: { fill: '#f5b726', dark: '#b47808', light: '#fef08a', roof: '#fcd34d', label: 'Vàng',       symbol: 'triangle' },
  green:  { fill: '#10b981', dark: '#047857', light: '#6ee7b7', roof: '#34d399', label: 'Xanh lá',    symbol: 'diamond' },
  purple: { fill: '#a855f7', dark: '#6b21a8', light: '#e9d5ff', roof: '#c084fc', label: 'Tím',        symbol: 'cross' },
  orange: { fill: '#f97316', dark: '#b4410c', light: '#fed7aa', roof: '#fb923c', label: 'Cam',        symbol: 'ring' },
  cyan:   { fill: '#06b6d4', dark: '#0e7490', light: '#a5f3fc', roof: '#22d3ee', label: 'Ngọc',       symbol: 'star' },
});

/**
 * Returns all grid cells occupied by a car.
 * Convention: (row, col) is always the top-left anchor cell of the car.
 */
export function getCarCells(car) {
  const len = car.length || 2;
  const cells = [];
  const vertical = car.dir === 'U' || car.dir === 'D';
  for (let i = 0; i < len; i++) {
    cells.push({
      row: vertical ? car.row + i : car.row,
      col: vertical ? car.col : car.col + i,
    });
  }
  return cells;
}

/**
 * Returns the front-most cell of a car along its facing direction.
 */
export function getCarFrontCell(car) {
  const len = car.length || 2;
  switch (car.dir) {
    case 'U': return { row: car.row, col: car.col };
    case 'D': return { row: car.row + len - 1, col: car.col };
    case 'L': return { row: car.row, col: car.col };
    case 'R': return { row: car.row, col: car.col + len - 1 };
    default:  return { row: car.row, col: car.col };
  }
}

/**
 * Computes the top-left anchor (row, col) for a car spawned immediately in front of a tunnel.
 */
export function getTunnelSpawnAnchor(tunnel, carLength = 2) {
  switch (tunnel.dir) {
    case 'D': return { row: tunnel.row + 1, col: tunnel.col };
    case 'U': return { row: tunnel.row - carLength, col: tunnel.col };
    case 'R': return { row: tunnel.row, col: tunnel.col + 1 };
    case 'L': return { row: tunnel.row, col: tunnel.col - carLength };
    default:  return { row: tunnel.row, col: tunnel.col };
  }
}

/**
 * Builds a 2D occupancy map for the current state.
 * Each cell is either null or { type: 'car'|'obstacle'|'tunnel', id }.
 */
export function buildOccupancyGrid(state) {
  const grid = Array.from({ length: state.rows }, () =>
    Array.from({ length: state.cols }, () => null)
  );

  for (const obs of state.obstacles) {
    if (obs.row >= 0 && obs.row < state.rows && obs.col >= 0 && obs.col < state.cols) {
      grid[obs.row][obs.col] = { type: 'obstacle', id: obs.id };
    }
  }

  for (const tunnel of state.tunnels) {
    if (tunnel.row >= 0 && tunnel.row < state.rows && tunnel.col >= 0 && tunnel.col < state.cols) {
      grid[tunnel.row][tunnel.col] = { type: 'tunnel', id: tunnel.id };
    }
  }

  for (const car of state.cars) {
    if (car.removed) continue;
    for (const cell of getCarCells(car)) {
      if (cell.row >= 0 && cell.row < state.rows && cell.col >= 0 && cell.col < state.cols) {
        grid[cell.row][cell.col] = { type: 'car', id: car.id };
      }
    }
  }

  return grid;
}

/**
 * Checks whether a car can exit to the board edge.
 * - For 1x1 cars facing DOWN ('D'): finds the shortest unobstructed 4-way BFS path
 *   through empty cells around obstacles/cars to the bottom road (row === rows - 1).
 * - For multi-cell or U/L/R cars: performs a straight-line raycast along car.dir.
 */
export function checkCarPath(state, carId, precomputedGrid = null) {
  const car = state.cars.find((c) => c.id === carId && !c.removed);
  if (!car) {
    return { canExit: false, reason: 'not_found' };
  }

  const grid = precomputedGrid || buildOccupancyGrid(state);

  if ((car.length || 2) === 1 && car.dir === 'D') {
    const startR = car.row;
    const startC = car.col;

    if (startR === state.rows - 1) {
      return {
        canExit: true,
        stepsToEdge: 0,
        exitEdgeCell: { row: state.rows, col: startC },
        exitPath: [{ row: startR, col: startC }],
      };
    }

    const totalCells = state.rows * state.cols;
    const visited = new Uint8Array(totalCells);
    const parent = new Int32Array(totalCells).fill(-1);
    const queue = [];
    const startKey = startR * state.cols + startC;
    visited[startKey] = 1;
    queue.push(startKey);

    // Prefer moving downward first, then left/right, then up
    const dirs = [
      [1, 0],
      [0, -1],
      [0, 1],
      [-1, 0],
    ];

    let head = 0;
    let foundKey = -1;
    let bestBlocker = null;
    let bestBlockerRow = -1;

    while (head < queue.length) {
      const cur = queue[head++];
      const r = Math.floor(cur / state.cols);
      const c = cur % state.cols;

      for (const [dr, dc] of dirs) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nr >= state.rows || nc < 0 || nc >= state.cols) continue;

        const occ = grid[nr][nc];
        if (occ) {
          // Track lowest/closest blocker for visual bump feedback
          if (nr > bestBlockerRow) {
            bestBlockerRow = nr;
            bestBlocker = { row: nr, col: nc, type: occ.type, id: occ.id };
          }
          continue;
        }

        const nKey = nr * state.cols + nc;
        if (visited[nKey]) continue;
        visited[nKey] = 1;
        parent[nKey] = cur;

        if (nr === state.rows - 1) {
          foundKey = nKey;
          break;
        }
        queue.push(nKey);
      }
      if (foundKey !== -1) break;
    }

    if (foundKey !== -1) {
      const exitPath = [];
      let trace = foundKey;
      while (trace !== -1) {
        exitPath.push({
          row: Math.floor(trace / state.cols),
          col: trace % state.cols,
        });
        trace = parent[trace];
      }
      exitPath.reverse();
      const last = exitPath[exitPath.length - 1];
      return {
        canExit: true,
        stepsToEdge: exitPath.length - 1,
        exitEdgeCell: { row: state.rows, col: last.col },
        exitPath,
      };
    }

    // Prefer direct front blocker if occupied
    if (startR + 1 < state.rows && grid[startR + 1][startC]) {
      const frontOcc = grid[startR + 1][startC];
      bestBlocker = { row: startR + 1, col: startC, type: frontOcc.type, id: frontOcc.id };
    }

    return {
      canExit: false,
      stepsBeforeBlock: 0,
      blockedAt: bestBlocker ? { row: bestBlocker.row, col: bestBlocker.col } : null,
      blockerType: bestBlocker ? bestBlocker.type : null,
      blockerId: bestBlocker ? bestBlocker.id : null,
    };
  }

  const vec = DIR_VECTORS[car.dir];
  const front = getCarFrontCell(car);

  let r = front.row + vec.dr;
  let c = front.col + vec.dc;
  let steps = 0;

  while (r >= 0 && r < state.rows && c >= 0 && c < state.cols) {
    const occupant = grid[r][c];
    if (occupant) {
      return {
        canExit: false,
        stepsBeforeBlock: steps,
        blockedAt: { row: r, col: c },
        blockerType: occupant.type,
        blockerId: occupant.id,
      };
    }
    steps++;
    r += vec.dr;
    c += vec.dc;
  }

  return {
    canExit: true,
    stepsToEdge: steps,
    exitEdgeCell: { row: r, col: c },
  };
}

/**
 * Returns IDs of all active cars on the board that can currently exit.
 */
export function getMovableCarIds(state) {
  const grid = buildOccupancyGrid(state);
  const movable = [];
  for (const car of state.cars) {
    if (car.removed) continue;
    if (checkCarPath(state, car.id, grid).canExit) {
      movable.push(car.id);
    }
  }
  return movable;
}

/**
 * Spawns cars from any tunnel whose spawn footprint is completely clear.
 * Returns the list of newly spawned car objects.
 */
export function processTunnels(state) {
  const spawned = [];
  let changed = true;

  while (changed) {
    changed = false;
    const grid = buildOccupancyGrid(state);

    for (const tunnel of state.tunnels) {
      if (tunnel.spawnedCount >= tunnel.queue.length) continue;

      const nextSpec = tunnel.queue[tunnel.spawnedCount];
      const len = nextSpec.length || 2;
      const anchor = getTunnelSpawnAnchor(tunnel, len);
      const candidate = {
        id: `${tunnel.id}_car_${tunnel.spawnedCount + 1}`,
        row: anchor.row,
        col: anchor.col,
        dir: tunnel.dir,
        length: len,
        color: nextSpec.color,
        mystery: Boolean(nextSpec.mystery),
        revealed: !nextSpec.mystery,
        removed: false,
        spawnedFromTunnelId: tunnel.id,
      };

      const cells = getCarCells(candidate);
      const canSpawn = cells.every(
        (cell) =>
          cell.row >= 0 &&
          cell.row < state.rows &&
          cell.col >= 0 &&
          cell.col < state.cols &&
          grid[cell.row][cell.col] === null
      );

      if (canSpawn) {
        tunnel.spawnedCount++;
        state.cars.push(candidate);
        spawned.push(candidate);
        changed = true;
        break; // Rebuild occupancy grid before checking remaining tunnels
      }
    }
  }

  return spawned;
}

/**
 * Reveals any mystery ('?') car whose straight exit path is now completely clear.
 * This keeps mystery cars strategic (hidden while blocked) yet 100% fair (no blind guessing).
 */
export function updateMysteryReveals(state) {
  const grid = buildOccupancyGrid(state);
  const newlyRevealed = [];

  for (const car of state.cars) {
    if (car.removed || !car.mystery || car.revealed) continue;
    if (checkCarPath(state, car.id, grid).canExit) {
      car.revealed = true;
      newlyRevealed.push(car.id);
    }
  }

  return newlyRevealed;
}

/**
 * Inserts a color into the holding tray, grouping identical colors side-by-side.
 * If 3 matching colors accumulate, removes that triplet and reports the match.
 */
export function insertIntoTray(tray, color) {
  const nextTray = tray.slice();

  // Group matching colors adjacent to the last matching entry (Grand Games Car Match style)
  let insertIndex = nextTray.length;
  for (let i = nextTray.length - 1; i >= 0; i--) {
    if (nextTray[i] === color) {
      insertIndex = i + 1;
      break;
    }
  }
  nextTray.splice(insertIndex, 0, color);

  // Check if this color now has 3 items in the tray
  const matchingIndices = [];
  for (let i = 0; i < nextTray.length; i++) {
    if (nextTray[i] === color) matchingIndices.push(i);
  }

  let matched = false;
  let matchedIndices = [];
  if (matchingIndices.length >= 3) {
    matched = true;
    matchedIndices = matchingIndices.slice(0, 3);
    // Remove from highest index to lowest so indices stay valid
    for (let i = matchedIndices.length - 1; i >= 0; i--) {
      nextTray.splice(matchedIndices[i], 1);
    }
  }

  return {
    tray: nextTray,
    insertIndex,
    matched,
    matchedColor: matched ? color : null,
    matchedIndices,
  };
}

/**
 * Evaluates current win/lose/playing status of a state.
 */
export function evaluateStatus(state) {
  const activeCars = state.cars.filter((c) => !c.removed);
  const remainingInTunnels = state.tunnels.reduce(
    (sum, t) => sum + (t.queue.length - t.spawnedCount),
    0
  );

  if (activeCars.length === 0 && remainingInTunnels === 0 && state.tray.length === 0) {
    return { status: 'won', reason: 'cleared' };
  }

  if (state.tray.length >= state.traySize) {
    return { status: 'lost', reason: 'tray_full' };
  }

  if (activeCars.length > 0 && getMovableCarIds(state).length === 0) {
    return { status: 'lost', reason: 'deadlock' };
  }

  return { status: 'playing', reason: null };
}

/**
 * Creates a fresh mutable game state from a level definition JSON object.
 */
export function createLevelState(level) {
  const state = {
    levelId: level.id,
    rows: level.rows,
    cols: level.cols,
    traySize: level.traySize || DEFAULT_TRAY_SIZE,
    obstacles: (level.obstacles || []).map((o, idx) => ({
      id: o.id || `obs_${idx + 1}`,
      row: o.row,
      col: o.col,
    })),
    tunnels: (level.tunnels || []).map((t, idx) => ({
      id: t.id || `tunnel_${idx + 1}`,
      row: t.row,
      col: t.col,
      dir: t.dir,
      queue: (t.queue || []).map((q) => ({
        color: q.color,
        length: q.length || 2,
        mystery: Boolean(q.mystery),
      })),
      spawnedCount: 0,
    })),
    cars: (level.cars || []).map((c, idx) => ({
      id: c.id || `car_${idx + 1}`,
      row: c.row,
      col: c.col,
      dir: c.dir,
      length: c.length || 2,
      color: c.color,
      mystery: Boolean(c.mystery),
      revealed: !c.mystery,
      removed: false,
      spawnedFromTunnelId: null,
    })),
    tray: [],
    moves: 0,
    status: 'playing',
    loseReason: null,
  };

  processTunnels(state);
  updateMysteryReveals(state);

  const evalRes = evaluateStatus(state);
  state.status = evalRes.status;
  state.loseReason = evalRes.reason;

  return state;
}

/**
 * Deep-clones a game state (used by Solver and Undo/Simulation).
 */
export function cloneState(state) {
  return {
    levelId: state.levelId,
    rows: state.rows,
    cols: state.cols,
    traySize: state.traySize,
    obstacles: state.obstacles, // immutable
    tunnels: state.tunnels.map((t) => ({
      ...t,
      queue: t.queue, // immutable spec array
    })),
    cars: state.cars.map((c) => ({ ...c })),
    tray: state.tray.slice(),
    moves: state.moves,
    status: state.status,
    loseReason: state.loseReason,
  };
}

/**
 * Counts total cars in a level (initial board cars + all tunnel queued cars).
 */
export function countTotalCarsInLevel(level) {
  const boardCount = (level.cars || []).length;
  const tunnelCount = (level.tunnels || []).reduce((sum, t) => sum + (t.queue || []).length, 0);
  return boardCount + tunnelCount;
}

/**
 * Attempts to extract a car by ID on the given state (mutates state if valid).
 * Returns a detailed transition result used for both animations and Solver.
 */
export function applyMove(state, carId) {
  if (state.status !== 'playing') {
    return { ok: false, reason: 'game_over' };
  }

  const car = state.cars.find((c) => c.id === carId && !c.removed);
  if (!car) {
    return { ok: false, reason: 'not_found' };
  }

  const path = checkCarPath(state, carId);
  if (!path.canExit) {
    return { ok: false, reason: 'blocked', path };
  }

  // Extract car from board
  car.removed = true;
  car.revealed = true;
  state.moves++;

  // Update tray & check Match-3
  const trayResult = insertIntoTray(state.tray, car.color);
  state.tray = trayResult.tray;

  // Spawn any cars from tunnels that were just unblocked
  const spawnedCars = processTunnels(state);

  // Reveal any mystery cars whose path just became clear
  const revealedIds = updateMysteryReveals(state);

  // Re-evaluate win / lose / deadlock
  const evalRes = evaluateStatus(state);
  state.status = evalRes.status;
  state.loseReason = evalRes.reason;

  return {
    ok: true,
    car,
    path,
    trayResult,
    spawnedCars,
    revealedIds,
    status: state.status,
    loseReason: state.loseReason,
  };
}

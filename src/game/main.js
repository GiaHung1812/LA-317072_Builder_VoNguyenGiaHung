/**
 * Main Game Controller for "Car Match — Bãi Đỗ Xe Sân Thượng".
 * Handles smooth arc-filleted corner steering, diegetic headlight path caching,
 * sparse nocturnal drizzle & wet ripples, rapid-tap slot reservation, and Dev Solver Drawer.
 */

import {
  COLOR_PALETTE,
  applyMove,
  buildOccupancyGrid,
  checkCarPath,
  countTotalCarsInLevel,
  createLevelState,
} from '../core/rules.js';
import { analyzeLevel } from '../core/solver.js';
import {
  computeLayout,
  getCarRect,
  renderGame,
} from './renderer.js';
import { loadAllSprites } from './sprites.js';

const SAMPLE_LEVEL_6_JSON = JSON.stringify(
  {
    id: 6,
    name: 'Màn 6',
    concept: 'Màn nạp trực tiếp từ JSON (toàn bộ xe hướng xuống + mê cung đảo vỉa hè)',
    hint: 'Thêm màn mới chỉ bằng JSON — không cần sửa code.',
    rows: 6,
    cols: 7,
    traySize: 7,
    obstacles: [
      { id: 'o1', row: 0, col: 0 },
      { id: 'o2', row: 0, col: 1 },
      { id: 'o3', row: 0, col: 3 },
      { id: 'o4', row: 0, col: 5 },
      { id: 'o5', row: 0, col: 6 },
      { id: 'o6', row: 3, col: 2 },
      { id: 'o7', row: 3, col: 4 },
      { id: 'o8', row: 5, col: 1 },
      { id: 'o9', row: 5, col: 3 },
      { id: 'o10', row: 5, col: 5 },
    ],
    tunnels: [
      {
        id: 't1',
        row: 0,
        col: 2,
        dir: 'D',
        queue: [
          { color: 'orange', length: 1 },
          { color: 'purple', length: 1 },
        ],
      },
      {
        id: 't2',
        row: 0,
        col: 4,
        dir: 'D',
        queue: [
          { color: 'yellow', length: 1 },
          { color: 'green', length: 1 },
        ],
      },
    ],
    cars: [
      { id: 'c1',  row: 1, col: 1, dir: 'D', length: 1, color: 'red' },
      { id: 'c2',  row: 1, col: 5, dir: 'D', length: 1, color: 'blue' },
      { id: 'c3',  row: 2, col: 1, dir: 'D', length: 1, color: 'orange' },
      { id: 'c4',  row: 2, col: 2, dir: 'D', length: 1, color: 'purple', mystery: true },
      { id: 'c5',  row: 2, col: 3, dir: 'D', length: 1, color: 'green' },
      { id: 'c6',  row: 2, col: 4, dir: 'D', length: 1, color: 'yellow' },
      { id: 'c7',  row: 2, col: 5, dir: 'D', length: 1, color: 'red' },
      { id: 'c8',  row: 3, col: 3, dir: 'D', length: 1, color: 'blue' },
      { id: 'c9',  row: 4, col: 1, dir: 'D', length: 1, color: 'green' },
      { id: 'c10', row: 4, col: 2, dir: 'D', length: 1, color: 'yellow' },
      { id: 'c11', row: 4, col: 3, dir: 'D', length: 1, color: 'orange', mystery: true },
      { id: 'c12', row: 4, col: 4, dir: 'D', length: 1, color: 'purple' },
      { id: 'c13', row: 5, col: 2, dir: 'D', length: 1, color: 'red' },
      { id: 'c14', row: 5, col: 4, dir: 'D', length: 1, color: 'blue' },
    ],
  },
  null,
  2
);

// DOM Elements
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const levelSelectBar = document.getElementById('levelSelectBar');
const levelTitleEl = document.getElementById('levelTitle');
const carsLeftBadgeEl = document.getElementById('carsLeftBadge');
const comboBadgeEl = document.getElementById('comboBadge');
const titleOverlay = document.getElementById('titleOverlay');
const btnStartGame = document.getElementById('btnStartGame');
const btnRestart = document.getElementById('btnRestart');
const btnToggleDev = document.getElementById('btnToggleDev');
const devBackdrop = document.getElementById('devBackdrop');
const btnCloseDev = document.getElementById('btnCloseDev');
const btnAnalyzeCurrent = document.getElementById('btnAnalyzeCurrent');
const btnAnalyzeAll = document.getElementById('btnAnalyzeAll');
const solverOutputEl = document.getElementById('solverOutput');
const customLevelInput = document.getElementById('customLevelInput');
const btnTestCustomLevel = document.getElementById('btnTestCustomLevel');
const btnPlayCustomLevel = document.getElementById('btnPlayCustomLevel');
const customLevelStatusEl = document.getElementById('customLevelStatus');

const modalOverlay = document.getElementById('modalOverlay');
const modalBadge = document.getElementById('modalBadge');
const modalTitle = document.getElementById('modalTitle');
const modalDesc = document.getElementById('modalDesc');
const modalStats = document.getElementById('modalStats');
const btnModalRestart = document.getElementById('btnModalRestart');

// Runtime State
let levelsData = [];
let currentLevelIndex = 0;
let currentLevelDef = null;
let state = null;
let layout = null;
let carPathInfo = new Map();

// Animation & Atmospheric State
let elapsedTime = 0;
let lastFrameTime = 0;
let uidCounter = 1;
let matchGroupCounter = 1;
let hoveredCarId = null;
let bumpAnim = null;
let blockerFlash = null;
let impactRing = null;
let spawnAnims = new Map();
let revealAnims = new Map();
let drivingCars = [];
let visualTray = [];
let particles = [];
let floatingTexts = [];
let skidMarks = [];
let shockwaves = [];
let floorBanner = null;
let fireworkTimer = 0;
let fireworkBurstsLeft = 0;
let comboCount = 0;
let comboTimer = 0;
let bestCombo = 0;
let shakeIntensity = 0;
let peakTrayUsed = 0;
let endModalShown = false;
let pendingWinTimer = null;

async function init() {
  customLevelInput.value = SAMPLE_LEVEL_6_JSON;

  try {
    const [resp] = await Promise.all([
      fetch('./data/levels.json', { cache: 'no-store' }),
      loadAllSprites(),
    ]);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    if (!Array.isArray(data.levels) || data.levels.length === 0) {
      throw new Error('data/levels.json không có mảng levels hợp lệ.');
    }
    levelsData = data.levels;
  } catch (err) {
    levelTitleEl.textContent = `Lỗi tải levels.json (${err.message})`;
    return;
  }

  renderLevelButtons();
  loadLevelByIndex(0);
  floorBanner = null; // Wait until player clicks Start on the Title Overlay
  bindEvents();
  handleResize();

  lastFrameTime = performance.now();
  requestAnimationFrame(loop);
}

/**
 * Recomputes raycast clearance for all parked cars once per board change
 * so headlights dynamically clip cleanly against obstacles with zero per-frame overhead!
 */
function refreshCarPathCache() {
  carPathInfo.clear();
  if (!state) return;
  const grid = buildOccupancyGrid(state);
  for (const car of state.cars) {
    if (car.removed) continue;
    carPathInfo.set(car.id, checkCarPath(state, car.id, grid));
  }
}

function renderLevelButtons() {
  levelSelectBar.innerHTML = '';
  if (btnAnalyzeAll) {
    btnAnalyzeAll.textContent = `Kiểm tra cả ${levelsData.length} màn`;
  }
  levelsData.forEach((lvl, idx) => {
    const btn = document.createElement('button');
    btn.className = 'level-pill';
    if (idx === currentLevelIndex) btn.classList.add('active');
    btn.textContent = String(lvl.id);
    btn.setAttribute('aria-label', `Màn ${lvl.id}`);
    btn.title = `Màn ${lvl.id}`;
    btn.addEventListener('click', () => {
      if (titleOverlay) titleOverlay.classList.add('hidden');
      loadLevelByIndex(idx);
    });
    levelSelectBar.appendChild(btn);
  });
}

function loadLevelByIndex(index) {
  currentLevelIndex = Math.max(0, Math.min(index, levelsData.length - 1));
  loadLevelObject(levelsData[currentLevelIndex]);
  renderLevelButtons();
}

function loadLevelObject(levelDef, announceFloor = true) {
  if (pendingWinTimer !== null) {
    window.clearTimeout(pendingWinTimer);
    pendingWinTimer = null;
  }

  currentLevelDef = levelDef;
  state = createLevelState(levelDef);
  refreshCarPathCache();

  hoveredCarId = null;
  bumpAnim = null;
  blockerFlash = null;
  impactRing = null;
  spawnAnims.clear();
  revealAnims.clear();
  drivingCars = [];
  visualTray = [];
  particles = [];
  floatingTexts = [];
  skidMarks = [];
  shockwaves = [];
  comboCount = 0;
  comboTimer = 0;
  bestCombo = 0;
  fireworkBurstsLeft = 0;
  shakeIntensity = 0;
  peakTrayUsed = 0;
  endModalShown = false;

  if (announceFloor) {
    floorBanner = {
      floorTag: `MÀN ${levelDef.id}`,
      title: `Màn ${levelDef.id}`,
      progress: 0,
    };
  }

  modalOverlay.classList.add('hidden');
  levelTitleEl.textContent = `Màn ${levelDef.id}`;

  recomputeLayout();
  updateHud();
}

function recomputeLayout() {
  if (!state) return;
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(300, Math.floor(rect.width));
  const h = Math.max(380, Math.floor(rect.height));

  if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const hasSideOrTopExit =
    state.cars.some((c) => !c.removed && c.dir !== 'D') ||
    state.tunnels.some((t) => t.dir !== 'D');
  layout = computeLayout(w, h, state.rows, state.cols, state.traySize, hasSideOrTopExit);
  syncVisualTrayTargets(true);
}

function handleResize() {
  recomputeLayout();
}

function updateHud() {
  if (!state || !currentLevelDef) return;
  const activeBoard = state.cars.filter((c) => !c.removed).length;
  const inTunnels = state.tunnels.reduce((s, t) => s + (t.queue.length - t.spawnedCount), 0);
  const remaining = activeBoard + inTunnels;
  const totalCars = countTotalCarsInLevel(currentLevelDef);

  carsLeftBadgeEl.textContent = `${remaining}/${totalCars}`;

  if (comboBadgeEl) {
    if (comboCount >= 2 && comboTimer > 0) {
      comboBadgeEl.textContent = `×${comboCount}`;
      comboBadgeEl.classList.remove('hidden');
    } else {
      comboBadgeEl.classList.add('hidden');
    }
  }
}

function smoothCorners(rawPts, cornerRadius = 18) {
  if (rawPts.length < 3) return rawPts;
  const out = [rawPts[0]];

  for (let i = 1; i < rawPts.length - 1; i++) {
    const prev = rawPts[i - 1];
    const curr = rawPts[i];
    const next = rawPts[i + 1];

    const v1x = prev.x - curr.x;
    const v1y = prev.y - curr.y;
    const d1 = Math.hypot(v1x, v1y);

    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const d2 = Math.hypot(v2x, v2y);

    const r = Math.min(cornerRadius, d1 * 0.42, d2 * 0.42);
    if (r < 3) {
      out.push(curr);
      continue;
    }

    const pStart = { x: curr.x + (v1x / d1) * r, y: curr.y + (v1y / d1) * r };
    const pEnd = { x: curr.x + (v2x / d2) * r, y: curr.y + (v2y / d2) * r };

    const steps = 4;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const omt = 1 - t;
      out.push({
        x: omt * omt * pStart.x + 2 * omt * t * curr.x + t * t * pEnd.x,
        y: omt * omt * pStart.y + 2 * omt * t * curr.y + t * t * pEnd.y,
      });
    }
  }

  out.push(rawPts[rawPts.length - 1]);
  return out;
}

function buildExitWaypoints(car, startRect, targetSlot, exitPath = null) {
  const roadMidY =
    layout.boardY +
    layout.boardH +
    Math.min(20, (layout.trayY - (layout.boardY + layout.boardH)) * 0.48);

  if (exitPath && exitPath.length > 0) {
    const raw = [{ x: startRect.cx, y: startRect.cy }];
    const pts = exitPath.map((cell) => ({
      x: layout.boardX + (cell.col + 0.5) * layout.cellSize,
      y: layout.boardY + (cell.row + 0.5) * layout.cellSize,
    }));

    // Keep only corner turns along the BFS path so straight runs stay crisp
    for (let i = 1; i < pts.length; i++) {
      const prev = raw[raw.length - 1];
      const curr = pts[i];
      const next = i + 1 < pts.length ? pts[i + 1] : { x: curr.x, y: roadMidY };
      const dx1 = Math.sign(Math.round(curr.x - prev.x));
      const dy1 = Math.sign(Math.round(curr.y - prev.y));
      const dx2 = Math.sign(Math.round(next.x - curr.x));
      const dy2 = Math.sign(Math.round(next.y - curr.y));
      if (dx1 !== dx2 || dy1 !== dy2 || i === pts.length - 1) {
        raw.push(curr);
      }
    }

    const lastCell = pts[pts.length - 1];
    raw.push({ x: lastCell.x, y: roadMidY });
    if (Math.abs(lastCell.x - targetSlot.cx) > 6) {
      raw.push({ x: targetSlot.cx, y: roadMidY });
    }
    raw.push({ x: targetSlot.cx, y: targetSlot.cy });
    return smoothCorners(raw, Math.max(12, layout.cellSize * 0.28));
  }

  const inset = Math.max(14, layout.roadMargin * 0.5);
  const roadTop = layout.roadY + inset;
  const roadBottom = roadMidY;
  const roadLeft = layout.roadX + inset;
  const roadRight = layout.roadX + layout.roadW - inset;
  const funnelX = layout.boardX + layout.boardW / 2;

  const raw = [{ x: startRect.cx, y: startRect.cy }];

  if (car.dir === 'U') {
    raw.push({ x: startRect.cx, y: roadTop });
    const sideX = startRect.cx <= funnelX ? roadLeft : roadRight;
    raw.push({ x: sideX, y: roadTop });
    raw.push({ x: sideX, y: roadBottom });
    raw.push({ x: targetSlot.cx, y: roadBottom });
  } else if (car.dir === 'L') {
    raw.push({ x: roadLeft, y: startRect.cy });
    raw.push({ x: roadLeft, y: roadBottom });
    raw.push({ x: targetSlot.cx, y: roadBottom });
  } else if (car.dir === 'R') {
    raw.push({ x: roadRight, y: startRect.cy });
    raw.push({ x: roadRight, y: roadBottom });
    raw.push({ x: targetSlot.cx, y: roadBottom });
  } else {
    raw.push({ x: startRect.cx, y: roadBottom });
    if (Math.abs(startRect.cx - targetSlot.cx) > 6) {
      raw.push({ x: targetSlot.cx, y: roadBottom });
    }
  }

  raw.push({ x: targetSlot.cx, y: targetSlot.cy });
  return smoothCorners(raw, Math.max(14, layout.cellSize * 0.3));
}

function reserveVisualTraySlot(color) {
  // Check if 2 uncommitted cars of this color are already in the tray (landed or in-flight)
  const sameColorPool = visualTray.filter(
    (it) => !it.popping && !it.willClear && it.color === color
  );

  const item = {
    uid: uidCounter++,
    color,
    landed: false,
    popping: false,
    popProgress: 0,
    willClear: false,
    matchGroupId: null,
    isTripletFinisher: false,
    x: layout.slots[0].cx,
    y: layout.slots[0].cy,
    targetX: layout.slots[0].cx,
    targetY: layout.slots[0].cy,
    scaleX: 1,
    scaleY: 1,
  };

  if (sameColorPool.length >= 2) {
    // 3rd matching car! Commit this triple immediately so it NEVER consumes an extra bay slot.
    // The 3rd car swoops directly onto the pair's midpoint to merge & pop!
    const gid = matchGroupCounter++;
    const p1 = sameColorPool[0];
    const p2 = sameColorPool[1];
    p1.willClear = true;
    p1.matchGroupId = gid;
    p2.willClear = true;
    p2.matchGroupId = gid;

    item.willClear = true;
    item.matchGroupId = gid;
    item.isTripletFinisher = true;

    const p2Index = visualTray.indexOf(p2);
    visualTray.splice(p2Index + 1, 0, item);
  } else {
    // Normal insertion: group next to existing uncommitted car of the same color
    const activeItems = visualTray.filter((it) => !it.popping && !it.isTripletFinisher);
    let insertIdx = activeItems.length;
    for (let i = activeItems.length - 1; i >= 0; i--) {
      if (!activeItems[i].willClear && activeItems[i].color === color) {
        insertIdx = i + 1;
        break;
      }
    }

    if (insertIdx >= activeItems.length) {
      visualTray.push(item);
    } else {
      const anchorItem = activeItems[insertIdx];
      const realIndex = visualTray.indexOf(anchorItem);
      visualTray.splice(realIndex, 0, item);
    }
  }

  syncVisualTrayTargets(false);
  return item;
}

function syncVisualTrayTargets(snapImmediately = false) {
  if (!layout) return;

  // 1. Determine which items occupy physical bays (0..traySize-1):
  //    - Never give a separate bay to a 3rd triplet finisher (it merges onto its pair!)
  //    - If rapid tapping creates > traySize items including willClear pairs, prioritize
  //      permanent (!willClear) items into bays 0..traySize-1 so tray NEVER overflows!
  const permanentItems = visualTray.filter((it) => !it.popping && !it.willClear);
  const clearingPairs = visualTray.filter((it) => !it.popping && it.willClear && !it.isTripletFinisher);

  const canKeepClearingInBays = permanentItems.length + clearingPairs.length <= layout.slots.length;
  const bayOccupants = canKeepClearingInBays
    ? visualTray.filter((it) => !it.popping && !it.isTripletFinisher)
    : permanentItems;

  bayOccupants.forEach((item, idx) => {
    const slot = layout.slots[Math.min(idx, layout.slots.length - 1)];
    item.slotIndex = idx;
    item.targetX = slot.cx;
    item.targetY = slot.cy;
    if (snapImmediately || !item.landed) {
      item.x = slot.cx;
      item.y = slot.cy;
    }
  });

  // If clearing pairs yielded their bays due to super-fast tapping, hover them cleanly above tray center
  if (!canKeepClearingInBays) {
    clearingPairs.forEach((item) => {
      item.slotIndex = -1;
      item.targetY = layout.slots[0].cy - 10;
    });
  }

  // 2. Point every 3rd triplet finisher straight to the midpoint of its two matching partners
  for (const item of visualTray) {
    if (item.popping || !item.isTripletFinisher) continue;
    item.slotIndex = -1;
    const partners = visualTray.filter(
      (p) => !p.popping && p.matchGroupId === item.matchGroupId && p !== item
    );
    if (partners.length >= 2) {
      item.targetX = (partners[0].targetX + partners[1].targetX) / 2;
      item.targetY = (partners[0].targetY + partners[1].targetY) / 2;
    } else if (partners.length === 1) {
      item.targetX = partners[0].targetX;
      item.targetY = partners[0].targetY;
    }
  }
}

function spawnParticles(x, y, colorHex, count = 14, shape = 'circle') {
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
    const speed = 75 + Math.random() * 145;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 40,
      gravity: 340,
      size: 2.8 + Math.random() * 3.4,
      color: colorHex,
      shape,
      rot: Math.random() * Math.PI,
      vrot: (Math.random() - 0.5) * 10,
      alpha: 1,
      life: 0.45 + Math.random() * 0.22,
      maxLife: 0.67,
    });
  }
}

function spawnTireSpray(x, y) {
  particles.push({
    x: x + (Math.random() - 0.5) * 6,
    y: y + (Math.random() - 0.5) * 6,
    vx: (Math.random() - 0.5) * 20,
    vy: -14 - Math.random() * 14,
    gravity: 0,
    size: 3.2 + Math.random() * 2.8,
    color: 'rgba(255, 255, 255, 0.78)',
    shape: 'circle',
    alpha: 0.78,
    life: 0.28,
    maxLife: 0.28,
  });
}

function spawnFloatingText(x, y, text, color = '#fef08a', fontSize = 15) {
  floatingTexts.push({
    x,
    y,
    vy: -42,
    text,
    color,
    fontSize,
    alpha: 1,
    life: 0.88,
    maxLife: 0.88,
  });
}

function findCarAtPoint(px, py) {
  if (!state || !layout) return null;
  for (const car of state.cars) {
    if (car.removed) continue;
    const r = getCarRect(layout, car);
    if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) {
      return car;
    }
  }
  return null;
}

function handleCarTap(car) {
  if (!state || state.status !== 'playing' || endModalShown) return;

  // Check logical tray capacity (excluding committed match-3 triples that are already clearing!)
  const effectiveTrayCount = visualTray.filter((it) => !it.popping && !it.willClear).length;
  if (effectiveTrayCount >= state.traySize) {
    shakeIntensity = Math.max(shakeIntensity, 2.5);
    return;
  }

  const startRect = getCarRect(layout, car);
  const pathCheck = checkCarPath(state, car.id);

  if (!pathCheck.canExit) {
    bumpAnim = { carId: car.id, progress: 0 };
    if (pathCheck.blockerId) {
      blockerFlash = { id: pathCheck.blockerId, timer: 0.36 };
    }
    if (pathCheck.blockedAt) {
      impactRing = {
        x: layout.boardX + (pathCheck.blockedAt.col + 0.5) * layout.cellSize,
        y: layout.boardY + (pathCheck.blockedAt.row + 0.5) * layout.cellSize,
        progress: 0,
      };
    }
    shakeIntensity = Math.max(shakeIntensity, 3);
    return;
  }

  const result = applyMove(state, car.id);
  if (!result.ok) return;

  const prevBlockedIds = new Set();
  for (const [cid, info] of carPathInfo.entries()) {
    if (info && !info.canExit) prevBlockedIds.add(cid);
  }

  refreshCarPathCache();
  for (const [cid, info] of carPathInfo.entries()) {
    if (info && info.canExit && prevBlockedIds.has(cid) && !revealAnims.has(cid)) {
      revealAnims.set(cid, { progress: 0 });
    }
  }

  const trayItem = reserveVisualTraySlot(car.color);
  // Peak tray tracks actual bays occupied (committed finisher merges into existing pair -> no extra slot!)
  const baysUsedNow = visualTray.filter((it) => !it.popping && !it.isTripletFinisher && !it.willClear).length
    + (trayItem.willClear ? 2 : 0);
  peakTrayUsed = Math.max(peakTrayUsed, Math.min(state.traySize, baysUsedNow));

  const waypoints = buildExitWaypoints(
    car,
    startRect,
    { cx: trayItem.targetX, cy: trayItem.targetY },
    result.path ? result.path.exitPath : null
  );

  const carPad = Math.max(4, layout.cellSize * 0.11);
  drivingCars.push({
    uid: trayItem.uid,
    trayItem,
    color: car.color,
    waypoints,
    segIndex: 0,
    x: startRect.cx,
    y: startRect.cy,
    angle: startRect.angle,
    lengthPx: (car.length || 1) * layout.cellSize - carPad * 2,
    widthPx: layout.cellSize - carPad * 2,
    scale: 1,
    speed: Math.max(700, layout.cellSize * 13.5),
    sprayTimer: 0,
  });

  for (const spawned of result.spawnedCars) {
    const tunnel = state.tunnels.find((t) => t.id === spawned.spawnedFromTunnelId);
    if (tunnel) {
      const tCx = layout.boardX + (tunnel.col + 0.5) * layout.cellSize;
      const tCy = layout.boardY + (tunnel.row + 0.5) * layout.cellSize;
      const sRect = getCarRect(layout, spawned);
      spawnAnims.set(spawned.id, {
        progress: 0,
        fromOffsetX: tCx - sRect.cx,
        fromOffsetY: tCy - sRect.cy,
      });
    }
  }

  if (result.revealedIds.length > 0) {
    for (const rid of result.revealedIds) {
      revealAnims.set(rid, { progress: 0 });
      const rCar = state.cars.find((c) => c.id === rid);
      if (rCar) {
        const rRect = getCarRect(layout, rCar);
        const pal = COLOR_PALETTE[rCar.color] || COLOR_PALETTE.yellow;
        spawnParticles(rRect.cx, rRect.cy, '#475060', 8, 'rect');
        spawnParticles(rRect.cx, rRect.cy, pal.light, 10, 'circle');
        spawnFloatingText(rRect.cx, rRect.cy - 12, 'LỘ MÀU!', '#fde68a');
      }
    }
  }

  updateHud();
}

function resolveVisualMatches() {
  // Pop any committed match-3 group as soon as all 3 of its cars have landed!
  const groups = new Map();
  for (const item of visualTray) {
    if (item.popping || !item.willClear || item.matchGroupId == null) continue;
    if (!groups.has(item.matchGroupId)) groups.set(item.matchGroupId, []);
    groups.get(item.matchGroupId).push(item);
  }

  let didMatch = false;
  for (const items of groups.values()) {
    if (items.length >= 3 && items.every((it) => it.landed)) {
      const triple = items.slice(0, 3);
      const pal = COLOR_PALETTE[triple[0].color] || COLOR_PALETTE.red;
      let midX = 0;
      let midY = 0;

      for (const it of triple) {
        it.popping = true;
        it.popProgress = 0;
        midX += it.x;
        midY += it.y;
        spawnParticles(it.x, it.y, '#ffffff', 5, 'star');
        spawnParticles(it.x, it.y, pal.light, 5, 'star');
      }

      comboCount = comboTimer > 0 ? comboCount + 1 : 1;
      comboTimer = 4.6;
      bestCombo = Math.max(bestCombo, comboCount);

      const cx = midX / 3;
      const cy = midY / 3;
      shockwaves.push({
        x: cx,
        y: cy,
        maxRadius: comboCount >= 2 ? 95 : 64,
        color: comboCount >= 2 ? '#fde047' : pal.light,
        progress: 0,
      });

      if (comboCount >= 2) {
        const label = comboCount >= 4 ? `FEVER ×${comboCount}!` : `COMBO ×${comboCount}!`;
        spawnFloatingText(cx, cy - 34, label, '#fde047', 19);
        spawnParticles(cx, cy, '#fde047', 12, 'rect');
      } else {
        spawnFloatingText(cx, cy - 26, '+3 GHÉP!', '#fde68a', 15);
      }
      shakeIntensity = Math.max(shakeIntensity, comboCount >= 2 ? 3.2 : 2.2);
      didMatch = true;
    }
  }

  if (didMatch) {
    syncVisualTrayTargets(false);
    updateHud();
  }
}

function checkEndModal() {
  if (endModalShown || !state) return;
  if (drivingCars.length > 0) return;
  if (visualTray.some((it) => it.popping)) return;

  if (state.status === 'won') {
    endModalShown = true;

    const hasNext = currentLevelIndex < levelsData.length - 1;
    if (hasNext) {
      fireworkBurstsLeft = 2;
      fireworkTimer = 0.04;
      const nextIdx = currentLevelIndex + 1;
      pendingWinTimer = window.setTimeout(() => {
        pendingWinTimer = null;
        loadLevelByIndex(nextIdx);
      }, 720);
    } else {
      fireworkBurstsLeft = 4;
      fireworkTimer = 0.04;
      floorBanner = {
        title: `Hoàn thành ${levelsData.length} màn!`,
        progress: 0,
        duration: 2.2,
      };
    }
  } else if (state.status === 'lost') {
    endModalShown = true;

    const activeBoard = state.cars.filter((c) => !c.removed).length;
    const inTunnels = state.tunnels.reduce((s, t) => s + (t.queue.length - t.spawnedCount), 0);

    modalBadge.textContent = 'CHƯA QUA MÀN';
    modalBadge.className = 'modal-badge lose';
    modalTitle.textContent =
      state.loseReason === 'deadlock' ? 'Bãi xe bị kẹt cứng!' : 'Khay chờ 7 ô đã đầy!';
    modalDesc.textContent =
      state.loseReason === 'deadlock'
        ? 'Không còn xe nào có lối thoát phía trước.'
        : `Đủ ${state.traySize} xe trên khay mà chưa ghép được bộ 3 nào.`;
    modalStats.innerHTML = `
      <div class="tel-cell"><div class="tel-label">ĐÃ RÚT</div><div class="tel-val">${state.moves}</div></div>
      <div class="tel-cell"><div class="tel-label">Ô KHAY</div><div class="tel-val">${state.tray.length}/${state.traySize}</div></div>
      <div class="tel-cell"><div class="tel-label">XE CÒN</div><div class="tel-val">${activeBoard + inTunnels}</div></div>
    `;
    modalOverlay.classList.remove('hidden');
  }
}

function loop(now) {
  let dt = (now - lastFrameTime) / 1000;
  lastFrameTime = now;
  if (dt > 0.05) dt = 0.05;
  if (dt < 0) dt = 0;

  elapsedTime += dt;
  updateAnimations(dt);

  const shakeOffset =
    shakeIntensity > 0.1
      ? {
          x: (Math.random() - 0.5) * 2 * shakeIntensity,
          y: (Math.random() - 0.5) * 2 * shakeIntensity,
        }
      : { x: 0, y: 0 };

  if (state && layout) {
    renderGame(ctx, layout, {
      state,
      time: elapsedTime,
      hoveredCarId,
      bumpAnim,
      blockerFlash,
      impactRing,
      spawnAnims,
      revealAnims,
      drivingCars,
      visualTray,
      particles,
      floatingTexts,
      shakeOffset,
      carPathInfo,
      skidMarks,
      shockwaves,
      floorBanner,
    });
  }

  requestAnimationFrame(loop);
}

function updateAnimations(dt) {
  if (shakeIntensity > 0) {
    shakeIntensity = Math.max(0, shakeIntensity - dt * 18);
  }

  // Combo streak countdown
  if (comboTimer > 0) {
    comboTimer -= dt;
    if (comboTimer <= 0) {
      comboTimer = 0;
      comboCount = 0;
      updateHud();
    }
  }

  // Floor arrival elevator banner
  if (floorBanner) {
    floorBanner.progress += dt / (floorBanner.duration || 1.1);
    if (floorBanner.progress >= 1) floorBanner = null;
  }

  // Celebratory rooftop fireworks on Win
  if (fireworkBurstsLeft > 0 && layout) {
    fireworkTimer -= dt;
    if (fireworkTimer <= 0) {
      const fx = layout.boardX + (0.18 + Math.random() * 0.64) * layout.boardW;
      const fy = layout.boardY + (0.15 + Math.random() * 0.45) * layout.boardH;
      const fwColors = ['#f5b726', '#f43f5e', '#38bdf8', '#34d399', '#c084fc'];
      const col = fwColors[fireworkBurstsLeft % fwColors.length];
      spawnParticles(fx, fy, col, 18, 'rect');
      spawnParticles(fx, fy, '#fffbeb', 10, 'circle');
      shockwaves.push({ x: fx, y: fy, maxRadius: 72, color: col, progress: 0 });
      fireworkBurstsLeft--;
      fireworkTimer = 0.32;
    }
  }

  // Fade tire skid trails & shockwave rings
  for (let i = skidMarks.length - 1; i >= 0; i--) {
    skidMarks[i].alpha -= dt * 1.35;
    if (skidMarks[i].alpha <= 0) skidMarks.splice(i, 1);
  }
  for (let i = shockwaves.length - 1; i >= 0; i--) {
    shockwaves[i].progress += dt / 0.36;
    if (shockwaves[i].progress >= 1) shockwaves.splice(i, 1);
  }

  if (bumpAnim) {
    bumpAnim.progress += dt / 0.24;
    if (bumpAnim.progress >= 1) bumpAnim = null;
  }

  if (blockerFlash) {
    blockerFlash.timer -= dt;
    if (blockerFlash.timer <= 0) blockerFlash = null;
  }

  if (impactRing) {
    impactRing.progress += dt / 0.28;
    if (impactRing.progress >= 1) impactRing = null;
  }

  for (const [id, anim] of spawnAnims.entries()) {
    anim.progress += dt / 0.26;
    if (anim.progress >= 1) spawnAnims.delete(id);
  }

  for (const [id, anim] of revealAnims.entries()) {
    anim.progress += dt / 0.34;
    if (anim.progress >= 1) revealAnims.delete(id);
  }

  for (let i = drivingCars.length - 1; i >= 0; i--) {
    const dc = drivingCars[i];
    const lastWp = dc.waypoints[dc.waypoints.length - 1];
    lastWp.x = dc.trayItem.targetX;
    lastWp.y = dc.trayItem.targetY;

    dc.sprayTimer -= dt;
    if (dc.sprayTimer <= 0 && dc.segIndex < dc.waypoints.length - 1) {
      const tailX = dc.x - Math.cos(dc.angle) * (dc.lengthPx * 0.45);
      const tailY = dc.y - Math.sin(dc.angle) * (dc.lengthPx * 0.45);
      spawnTireSpray(tailX, tailY);
      dc.sprayTimer = 0.04;
    }

    const prevX = dc.x;
    const prevY = dc.y;

    let remainingStep = dc.speed * dt;
    let arrived = false;

    while (remainingStep > 0 && dc.segIndex < dc.waypoints.length - 1) {
      const target = dc.waypoints[dc.segIndex + 1];
      const dx = target.x - dc.x;
      const dy = target.y - dc.y;
      const dist = Math.hypot(dx, dy);

      if (dist <= remainingStep) {
        dc.x = target.x;
        dc.y = target.y;
        remainingStep -= dist;
        dc.segIndex++;
        if (dc.segIndex >= dc.waypoints.length - 1) {
          arrived = true;
          break;
        }
      } else {
        dc.x += (dx / dist) * remainingStep;
        dc.y += (dy / dist) * remainingStep;
        const targetAngle =
          dc.segIndex >= dc.waypoints.length - 2
            ? Math.PI / 2
            : Math.atan2(dy, dx);
        dc.angle = lerpAngle(dc.angle, targetAngle, Math.min(1, dt * 24));
        remainingStep = 0;
      }
    }

    // Leave subtle wet tire wake / drift marks on the perimeter asphalt
    if (!arrived && dc.segIndex < dc.waypoints.length - 2 && Math.hypot(dc.x - prevX, dc.y - prevY) > 1.5) {
      const perpX = -Math.sin(dc.angle) * (dc.widthPx * 0.28);
      const perpY = Math.cos(dc.angle) * (dc.widthPx * 0.28);
      const backX = -Math.cos(dc.angle) * (dc.lengthPx * 0.32);
      const backY = -Math.sin(dc.angle) * (dc.lengthPx * 0.32);
      const isCombo = comboCount >= 2;
      skidMarks.push(
        { x1: prevX + backX + perpX, y1: prevY + backY + perpY, x2: dc.x + backX + perpX, y2: dc.y + backY + perpY, alpha: 0.9, isCombo },
        { x1: prevX + backX - perpX, y1: prevY + backY - perpY, x2: dc.x + backX - perpX, y2: dc.y + backY - perpY, alpha: 0.9, isCombo }
      );
      if (skidMarks.length > 90) skidMarks.splice(0, skidMarks.length - 90);
    }

    if (dc.segIndex >= dc.waypoints.length - 2) {
      const targetScale = layout && layout.slots[0]
        ? Math.min(1, (layout.slots[0].w * 0.84) / Math.max(20, dc.widthPx))
        : 0.88;
      dc.scale += (targetScale - dc.scale) * Math.min(1, dt * 15);
    }

    if (arrived) {
      dc.trayItem.landed = true;
      dc.trayItem.x = dc.trayItem.targetX;
      dc.trayItem.y = dc.trayItem.targetY;
      dc.trayItem.scaleX = 0.84;
      dc.trayItem.scaleY = 1.2;
      spawnTireSpray(dc.trayItem.x + 8, dc.trayItem.y - 16);
      spawnTireSpray(dc.trayItem.x - 4, dc.trayItem.y - 18);
      drivingCars.splice(i, 1);
      resolveVisualMatches();
      updateHud();
    }
  }

  for (let i = visualTray.length - 1; i >= 0; i--) {
    const item = visualTray[i];
    if (item.popping) {
      item.popProgress += dt / 0.24;
      if (item.popProgress >= 1) visualTray.splice(i, 1);
    } else if (item.landed) {
      item.x += (item.targetX - item.x) * Math.min(1, dt * 16);
      item.y += (item.targetY - item.y) * Math.min(1, dt * 16);
      item.scaleX += (1 - item.scaleX) * Math.min(1, dt * 14);
      item.scaleY += (1 - item.scaleY) * Math.min(1, dt * 14);
    }
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      particles.splice(i, 1);
      continue;
    }
    p.vy += (p.gravity ?? 300) * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.vrot) p.rot = (p.rot || 0) + p.vrot * dt;
    p.alpha = p.life / p.maxLife;
  }

  for (let i = floatingTexts.length - 1; i >= 0; i--) {
    const ft = floatingTexts[i];
    ft.life -= dt;
    if (ft.life <= 0) {
      floatingTexts.splice(i, 1);
      continue;
    }
    ft.y += ft.vy * dt;
    ft.alpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
  }

  checkEndModal();
}

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function renderSingleAnalysis(levelDef) {
  const res = analyzeLevel(levelDef, { trials: 200 });
  if (!res.valid) {
    solverOutputEl.innerHTML = `<div class="solver-err"><strong>Lỗi dữ liệu màn:</strong><ul>${res.validation.errors
      .map((e) => `<li>${e}</li>`)
      .join('')}</ul></div>`;
    return res;
  }

  const badge = res.solvable
    ? '<span class="tag ok">GIẢI ĐƯỢC</span>'
    : '<span class="tag fail">KHÔNG GIẢI ĐƯỢC</span>';

  solverOutputEl.innerHTML = `
    <div class="solver-card">
      <div class="solver-head">
        <strong>${levelDef.name || `Màn ${levelDef.id}`}</strong>
        ${badge}
      </div>
      <div class="solver-grid">
        <div>Lưới: <b>${levelDef.rows}×${levelDef.cols}</b></div>
        <div>Tổng xe: <b>${res.validation.stats.totalCars}</b> (${res.validation.stats.colors} màu)</div>
        <div>Số bước tối thiểu: <b>${res.minMoves ?? '-'}</b></div>
        <div>Đỉnh khay tối thiểu: <b>${res.minPeakTray ?? '-'}/${levelDef.traySize || 7}</b></div>
        <div>Thắng ngẫu nhiên: <b>${res.difficulty ? res.difficulty.randomWinRate + '%' : '-'}</b></div>
        <div>Trạng thái duyệt: <b>${res.statesExplored}</b> (${res.timeMs}ms)</div>
      </div>
      ${
        res.solvable
          ? `<div class="solver-path">Thứ tự mẫu: <code>${res.solutionPath.join(' → ')}</code></div>`
          : ''
      }
    </div>
  `;
  return res;
}

function renderAllLevelsAnalysis() {
  const rows = levelsData.map((lvl) => {
    const r = analyzeLevel(lvl, { trials: 200 });
    return `
      <tr>
        <td>${String(lvl.id).padStart(2, '0')}</td>
        <td>${lvl.rows}×${lvl.cols}</td>
        <td>${r.validation.stats?.totalCars ?? '-'}</td>
        <td>${r.solvable ? 'OK' : 'FAIL'}</td>
        <td>${r.minMoves ?? '-'}</td>
        <td>${r.minPeakTray ?? '-'}/${lvl.traySize || 7}</td>
        <td>${r.difficulty ? r.difficulty.randomWinRate + '%' : '-'}</td>
      </tr>
    `;
  });

  solverOutputEl.innerHTML = `
    <table class="solver-table">
      <thead>
        <tr>
          <th>Màn</th><th>Lưới</th><th>Xe</th><th>Giải</th><th>Bước</th><th>Khay</th><th>Rand%</th>
        </tr>
      </thead>
      <tbody>${rows.join('')}</tbody>
    </table>
  `;
}

function parseCustomLevel() {
  try {
    return { ok: true, level: JSON.parse(customLevelInput.value) };
  } catch (err) {
    return { ok: false, error: `Lỗi cú pháp JSON: ${err.message}` };
  }
}

function openDevDrawer() {
  devBackdrop.classList.remove('hidden');
  renderSingleAnalysis(currentLevelDef);
}

function closeDevDrawer() {
  devBackdrop.classList.add('hidden');
}

function bindEvents() {
  window.addEventListener('resize', handleResize);

  canvas.addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    const car = findCarAtPoint(e.clientX - rect.left, e.clientY - rect.top);
    if (car) handleCarTap(car);
  });

  canvas.addEventListener('pointermove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const car = findCarAtPoint(e.clientX - rect.left, e.clientY - rect.top);
    hoveredCarId = car ? car.id : null;
    canvas.style.cursor = car ? 'pointer' : 'default';
  });

  canvas.addEventListener('pointerleave', () => {
    hoveredCarId = null;
  });

  if (btnStartGame && titleOverlay) {
    btnStartGame.addEventListener('click', () => {
      titleOverlay.classList.add('hidden');
      floorBanner = {
        floorTag: `MÀN ${currentLevelDef.id}`,
        title: `Màn ${currentLevelDef.id}`,
        progress: 0,
      };
    });
  }

  btnRestart.addEventListener('click', () => loadLevelObject(currentLevelDef, false));
  btnModalRestart.addEventListener('click', () => loadLevelObject(currentLevelDef, false));

  btnToggleDev.addEventListener('click', openDevDrawer);
  btnCloseDev.addEventListener('click', closeDevDrawer);
  devBackdrop.addEventListener('click', (e) => {
    if (e.target === devBackdrop) closeDevDrawer();
  });

  btnAnalyzeCurrent.addEventListener('click', () => renderSingleAnalysis(currentLevelDef));
  btnAnalyzeAll.addEventListener('click', renderAllLevelsAnalysis);

  btnTestCustomLevel.addEventListener('click', () => {
    const parsed = parseCustomLevel();
    if (!parsed.ok) {
      customLevelStatusEl.textContent = parsed.error;
      customLevelStatusEl.className = 'custom-status err';
      return;
    }
    const res = renderSingleAnalysis(parsed.level);
    if (res.valid && res.solvable) {
      customLevelStatusEl.textContent = `Hợp lệ & giải được trong ${res.minMoves} bước (đỉnh khay ${res.minPeakTray}/${parsed.level.traySize || 7}).`;
      customLevelStatusEl.className = 'custom-status ok';
    } else if (!res.valid) {
      customLevelStatusEl.textContent = `Dữ liệu lỗi: ${res.validation.errors[0]}`;
      customLevelStatusEl.className = 'custom-status err';
    } else {
      customLevelStatusEl.textContent = 'Màn này không có lời giải (bị kẹt hoặc tràn khay).';
      customLevelStatusEl.className = 'custom-status err';
    }
  });

  btnPlayCustomLevel.addEventListener('click', () => {
    const parsed = parseCustomLevel();
    if (!parsed.ok) {
      customLevelStatusEl.textContent = parsed.error;
      customLevelStatusEl.className = 'custom-status err';
      return;
    }
    const res = renderSingleAnalysis(parsed.level);
    if (!res.valid) {
      customLevelStatusEl.textContent = `Không thể nạp: ${res.validation.errors[0]}`;
      customLevelStatusEl.className = 'custom-status err';
      return;
    }
    const existingIdx = levelsData.findIndex((l) => l.id === parsed.level.id);
    if (existingIdx >= 0) {
      levelsData[existingIdx] = parsed.level;
      loadLevelByIndex(existingIdx);
    } else {
      levelsData.push(parsed.level);
      loadLevelByIndex(levelsData.length - 1);
    }
    closeDevDrawer();
  });

  window.addEventListener('keydown', (e) => {
    if (document.activeElement && document.activeElement.tagName === 'TEXTAREA') return;
    if (e.key === 'r' || e.key === 'R') loadLevelObject(currentLevelDef, false);
    if (e.key === 'Escape') closeDevDrawer();
  });
}

init();

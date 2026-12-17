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
import {
  analyzeLevel,
  solveLevel,
} from '../core/solver.js';
import { sound } from './audio.js';
import {
  computeLayout,
  getCarRect,
  renderGame,
} from './renderer.js';
import { loadAllSprites } from './sprites.js';

const SAMPLE_LEVEL_6_JSON = JSON.stringify(
  {
    id: 6,
    name: 'Màn 6 · Demo Thêm Màn Không Sửa Code',
    concept: 'Màn nạp trực tiếp từ JSON để kiểm chứng Data-Driven + Solver',
    hint: 'Thêm màn mới chỉ bằng JSON — không cần sửa 1 dòng code.',
    rows: 6,
    cols: 6,
    traySize: 7,
    obstacles: [{ id: 'o1', row: 2, col: 2 }],
    tunnels: [
      {
        id: 't1',
        row: 0,
        col: 3,
        dir: 'D',
        queue: [{ color: 'purple', length: 2 }],
      },
    ],
    cars: [
      { id: 'c1', row: 0, col: 0, dir: 'L', length: 2, color: 'red' },
      { id: 'c2', row: 1, col: 0, dir: 'U', length: 2, color: 'blue', mystery: true },
      { id: 'c3', row: 1, col: 3, dir: 'D', length: 2, color: 'purple' },
      { id: 'c4', row: 0, col: 4, dir: 'R', length: 2, color: 'blue' },
      { id: 'c5', row: 2, col: 4, dir: 'R', length: 2, color: 'red' },
      { id: 'c6', row: 3, col: 1, dir: 'L', length: 2, color: 'purple', mystery: true },
      { id: 'c7', row: 4, col: 0, dir: 'L', length: 2, color: 'blue' },
      { id: 'c8', row: 5, col: 2, dir: 'R', length: 2, color: 'red' },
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
const parkingSignEl = document.getElementById('parkingSign');
const progressFillEl = document.getElementById('progressFill');
const carsLeftBadgeEl = document.getElementById('carsLeftBadge');
const movesBadgeEl = document.getElementById('movesBadge');
const comboBadgeEl = document.getElementById('comboBadge');
const titleOverlay = document.getElementById('titleOverlay');
const btnStartGame = document.getElementById('btnStartGame');
const btnRestart = document.getElementById('btnRestart');
const btnMute = document.getElementById('btnMute');
const btnHint = document.getElementById('btnHint');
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
const modalStars = document.getElementById('modalStars');
const modalTitle = document.getElementById('modalTitle');
const modalDesc = document.getElementById('modalDesc');
const modalStats = document.getElementById('modalStats');
const btnModalRestart = document.getElementById('btnModalRestart');
const btnModalNext = document.getElementById('btnModalNext');

// Runtime State
let levelsData = [];
let currentLevelIndex = 0;
let currentLevelDef = null;
let state = null;
let layout = null;
let levelStars = new Map(); // levelId -> best stars (1..3)
let carPathInfo = new Map();

// Animation & Atmospheric State
let elapsedTime = 0;
let lastFrameTime = 0;
let uidCounter = 1;
let matchGroupCounter = 1;
let hoveredCarId = null;
let hintCarId = null;
let bumpAnim = null;
let blockerFlash = null;
let impactRing = null;
let spawnAnims = new Map();
let revealAnims = new Map();
let drivingCars = [];
let visualTray = [];
let particles = [];
let floatingTexts = [];
let rainDrops = [];
let rainRipples = [];
let bgTraffic = [];
let skidMarks = [];
let shockwaves = [];
let floorBanner = null;
let fireworkTimer = 0;
let fireworkBurstsLeft = 0;
let comboCount = 0;
let comboTimer = 0;
let bestCombo = 0;
let rippleTimer = 0;
let shakeIntensity = 0;
let peakTrayUsed = 0;
let endModalShown = false;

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

function initRain(width, height) {
  rainDrops = [];
  const count = 24;
  for (let i = 0; i < count; i++) {
    rainDrops.push({
      x: Math.random() * width,
      y: Math.random() * height,
      speed: 220 + Math.random() * 140,
      len: 10 + Math.random() * 9,
    });
  }

  // Deep-below distant avenue traffic streaks moving across left/right/bottom streets
  bgTraffic = [];
  for (let i = 0; i < 10; i++) {
    const vertical = i < 6;
    const goPos = i % 2 === 0;
    const speed = 42 + Math.random() * 48;
    const laneX = i % 3 === 0 ? 12 + Math.random() * 20 : width - 12 - Math.random() * 20;
    const laneY = i < 8 ? 14 + Math.random() * 22 : height - 14 - Math.random() * 20;
    bgTraffic.push({
      x: vertical ? laneX : Math.random() * width,
      y: vertical ? Math.random() * height : laneY,
      vx: vertical ? 0 : goPos ? speed : -speed,
      vy: vertical ? (goPos ? speed : -speed) : 0,
      len: 0.28 + Math.random() * 0.22,
      headColor: goPos ? 'rgba(254, 240, 138, 0.55)' : 'rgba(255, 71, 87, 0.5)',
    });
  }
}

function renderLevelButtons() {
  levelSelectBar.innerHTML = '';
  levelsData.forEach((lvl, idx) => {
    const btn = document.createElement('button');
    btn.className = 'level-pill';
    if (idx === currentLevelIndex) btn.classList.add('active');
    const earned = levelStars.get(lvl.id) || 0;
    const starsHtml = [1, 2, 3]
      .map((s) => `<span class="${s <= earned ? 's-on' : ''}">★</span>`)
      .join('');
    btn.innerHTML = `<span class="pill-code">T${lvl.id}</span><span class="pill-stars">${starsHtml}</span>`;
    btn.setAttribute('aria-label', `Tầng ${lvl.id} - Màn ${lvl.id}`);
    btn.title = lvl.name;
    btn.addEventListener('click', () => {
      if (titleOverlay) titleOverlay.classList.add('hidden');
      sound.playFloorBell();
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
  currentLevelDef = levelDef;
  state = createLevelState(levelDef);
  refreshCarPathCache();

  hoveredCarId = null;
  hintCarId = null;
  bumpAnim = null;
  blockerFlash = null;
  impactRing = null;
  spawnAnims.clear();
  revealAnims.clear();
  drivingCars = [];
  visualTray = [];
  particles = [];
  floatingTexts = [];
  rainRipples = [];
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
      floorTag: `TẦNG ${levelDef.id}`,
      title: levelDef.name || `Màn ${levelDef.id}`,
      progress: 0,
    };
  }

  modalOverlay.classList.add('hidden');
  levelTitleEl.textContent = levelDef.name || `Màn ${levelDef.id}`;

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

  layout = computeLayout(w, h, state.rows, state.cols, state.traySize);
  if (rainDrops.length === 0) initRain(w, h);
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
  const clearedPct = totalCars > 0 ? Math.round(((totalCars - remaining) / totalCars) * 100) : 0;
  // Count only cars that will actually remain in the tray (exclude popping & already-committed match-3 triples)
  const effectiveTray = visualTray.filter((v) => !v.popping && !v.willClear).length;

  if (progressFillEl) {
    progressFillEl.style.width = `${clearedPct}%`;
  }
  carsLeftBadgeEl.textContent = `${remaining}/${totalCars} XE`;
  movesBadgeEl.textContent = `${state.moves} BƯỚC`;

  if (comboBadgeEl) {
    if (comboCount >= 2 && comboTimer > 0) {
      comboBadgeEl.textContent = comboCount >= 4 ? `BÙNG NỔ ×${comboCount}` : `COMBO ×${comboCount}`;
      comboBadgeEl.classList.remove('hidden');
    } else {
      comboBadgeEl.classList.add('hidden');
    }
  }

  // Hộp đèn trạng thái bãi xe Việt Nam: TRỐNG -> ĐÔNG -> ĐẦY!
  if (parkingSignEl) {
    const codeEl = parkingSignEl.querySelector('.lamp-code');
    const subEl = parkingSignEl.querySelector('.lamp-sub');
    if (effectiveTray >= state.traySize - 1) {
      if (codeEl) codeEl.textContent = '!';
      if (subEl) subEl.textContent = 'ĐẦY!';
      parkingSignEl.className = 'status-lamp full';
      parkingSignEl.title = 'Cảnh báo: khay sắp đầy!';
    } else if (effectiveTray >= Math.ceil(state.traySize * 0.55)) {
      if (codeEl) codeEl.textContent = 'P';
      if (subEl) subEl.textContent = 'ĐÔNG';
      parkingSignEl.className = 'status-lamp busy';
      parkingSignEl.title = 'Khay chờ đang đông';
    } else {
      if (codeEl) codeEl.textContent = 'P';
      if (subEl) subEl.textContent = 'TRỐNG';
      parkingSignEl.className = 'status-lamp vacant';
      parkingSignEl.title = 'Khay chờ còn trống';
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

function buildExitWaypoints(car, startRect, targetSlot) {
  const inset = layout.roadMargin * 0.5;
  const roadTop = layout.roadY + inset;
  const roadBottom = layout.roadY + layout.roadH - inset;
  const roadLeft = layout.roadX + inset;
  const roadRight = layout.roadX + layout.roadW - inset;
  const funnelX = layout.boardX + layout.boardW / 2;

  const raw = [{ x: startRect.cx, y: startRect.cy }];

  if (car.dir === 'U') {
    raw.push({ x: startRect.cx, y: roadTop });
    const sideX = startRect.cx <= funnelX ? roadLeft : roadRight;
    raw.push({ x: sideX, y: roadTop });
    raw.push({ x: sideX, y: roadBottom });
    raw.push({ x: funnelX, y: roadBottom });
  } else if (car.dir === 'L') {
    raw.push({ x: roadLeft, y: startRect.cy });
    raw.push({ x: roadLeft, y: roadBottom });
    raw.push({ x: funnelX, y: roadBottom });
  } else if (car.dir === 'R') {
    raw.push({ x: roadRight, y: startRect.cy });
    raw.push({ x: roadRight, y: roadBottom });
    raw.push({ x: funnelX, y: roadBottom });
  } else {
    raw.push({ x: startRect.cx, y: roadBottom });
    if (Math.abs(startRect.cx - funnelX) > 6) {
      raw.push({ x: funnelX, y: roadBottom });
    }
  }

  raw.push({ x: targetSlot.cx, y: targetSlot.cy });
  return smoothCorners(raw, Math.max(14, layout.roadMargin * 0.45));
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
    x: x + (Math.random() - 0.5) * 5,
    y: y + (Math.random() - 0.5) * 5,
    vx: (Math.random() - 0.5) * 18,
    vy: (Math.random() - 0.5) * 18,
    gravity: 0,
    size: 2.6 + Math.random() * 2.2,
    color: 'rgba(203, 213, 225, 0.55)',
    shape: 'circle',
    alpha: 0.55,
    life: 0.22,
    maxLife: 0.22,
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
    sound.playBlockedHonk();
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
    sound.playBlockedHonk();
    return;
  }

  const result = applyMove(state, car.id);
  if (!result.ok) return;

  refreshCarPathCache();
  hintCarId = null;
  sound.playTapDrive();

  const trayItem = reserveVisualTraySlot(car.color);
  // Peak tray tracks actual bays occupied (committed finisher merges into existing pair -> no extra slot!)
  const baysUsedNow = visualTray.filter((it) => !it.popping && !it.isTripletFinisher && !it.willClear).length
    + (trayItem.willClear ? 2 : 0);
  peakTrayUsed = Math.max(peakTrayUsed, Math.min(state.traySize, baysUsedNow));

  const waypoints = buildExitWaypoints(car, startRect, {
    cx: trayItem.targetX,
    cy: trayItem.targetY,
  });

  const carPad = Math.max(4, layout.cellSize * 0.1);
  drivingCars.push({
    uid: trayItem.uid,
    trayItem,
    color: car.color,
    waypoints,
    segIndex: 0,
    x: startRect.cx,
    y: startRect.cy,
    angle: startRect.angle,
    lengthPx: (car.length || 2) * layout.cellSize - carPad * 2,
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
    sound.playMysteryReveal();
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
        spawnParticles(it.x, it.y, pal.fill, 8, 'rect');
        spawnParticles(it.x, it.y, '#fef08a', 6, 'circle');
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
      sound.playMatchClear(comboCount);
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
    sound.playWin();

    // Chấm 1-3 sao theo độ khéo giữ khay thoáng
    let stars = 1;
    if (peakTrayUsed <= state.traySize - 1) stars = 2;
    if (peakTrayUsed <= Math.max(4, state.traySize - 2)) stars = 3;
    if (currentLevelDef.id >= 4 && peakTrayUsed <= state.traySize - 1) stars = 3;

    levelStars.set(currentLevelDef.id, Math.max(levelStars.get(currentLevelDef.id) || 0, stars));
    renderLevelButtons();

    fireworkBurstsLeft = 4;
    fireworkTimer = 0.05;

    const hasNext = currentLevelIndex < levelsData.length - 1;
    modalBadge.textContent = 'HOÀN THÀNH · THÔNG BÃI';
    modalBadge.className = 'modal-badge win';
    if (modalStars) {
      modalStars.innerHTML = [1, 2, 3]
        .map((n) => `<span class="star ${n <= stars ? 'lit' : ''}">★</span>`)
        .join('');
      modalStars.classList.remove('hidden');
    }
    modalTitle.textContent = currentLevelDef.name;
    modalDesc.textContent = hasNext
      ? 'Bãi đỗ sân thượng đã thông thoáng hoàn toàn!'
      : 'Bạn đã chinh phục tất cả các tầng đỗ xe!';
    modalStats.innerHTML = `
      <div class="tel-cell"><div class="tel-label">BƯỚC ĐI</div><div class="tel-val">${state.moves}</div></div>
      <div class="tel-cell"><div class="tel-label">ĐỈNH KHAY</div><div class="tel-val">${peakTrayUsed}/${state.traySize}</div></div>
      <div class="tel-cell"><div class="tel-label">MAX COMBO</div><div class="tel-val">×${Math.max(1, bestCombo)}</div></div>
    `;
    btnModalNext.classList.toggle('hidden', !hasNext);
    modalOverlay.classList.remove('hidden');
  } else if (state.status === 'lost') {
    endModalShown = true;
    sound.playLose();

    const activeBoard = state.cars.filter((c) => !c.removed).length;
    const inTunnels = state.tunnels.reduce((s, t) => s + (t.queue.length - t.spawnedCount), 0);

    modalBadge.textContent = 'ĐẦY KHAY · CHƯA QUA';
    modalBadge.className = 'modal-badge lose';
    if (modalStars) modalStars.classList.add('hidden');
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
    btnModalNext.classList.add('hidden');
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
    const onboardingCarId =
      currentLevelDef && currentLevelDef.id === 1 && state.moves === 0 && state.cars[0]
        ? state.cars[0].id
        : null;

    renderGame(ctx, layout, {
      state,
      time: elapsedTime,
      hoveredCarId,
      hintCarId,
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
      onboardingCarId,
      carPathInfo,
      rainDrops,
      rainRipples,
      bgTraffic,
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
    floorBanner.progress += dt / 1.1;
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

  // Deep-below street traffic trails
  if (layout) {
    for (const tr of bgTraffic) {
      tr.x += tr.vx * dt;
      tr.y += tr.vy * dt;
      if (tr.x > layout.canvasWidth + 45) tr.x = -45;
      if (tr.x < -45) tr.x = layout.canvasWidth + 45;
      if (tr.y > layout.canvasHeight + 45) tr.y = -45;
      if (tr.y < -45) tr.y = layout.canvasHeight + 45;
    }
  }

  // Fade wet drift tire skid trails & shockwave rings
  for (let i = skidMarks.length - 1; i >= 0; i--) {
    skidMarks[i].alpha -= dt * 1.35;
    if (skidMarks[i].alpha <= 0) skidMarks.splice(i, 1);
  }
  for (let i = shockwaves.length - 1; i >= 0; i--) {
    shockwaves[i].progress += dt / 0.36;
    if (shockwaves[i].progress >= 1) shockwaves.splice(i, 1);
  }

  // Sparse atmospheric raindrop streaks + wet concrete ripples
  if (layout) {
    for (const rd of rainDrops) {
      rd.x -= 62 * dt;
      rd.y += rd.speed * dt;
      if (rd.y > layout.canvasHeight + 15 || rd.x < -15) {
        rd.x = Math.random() * (layout.canvasWidth + 60);
        rd.y = -15 - Math.random() * 40;
      }
    }

    rippleTimer -= dt;
    if (rippleTimer <= 0 && rainRipples.length < 5) {
      rainRipples.push({
        x: layout.boardX + Math.random() * layout.boardW,
        y: layout.boardY + Math.random() * layout.boardH,
        progress: 0,
      });
      rippleTimer = 0.35 + Math.random() * 0.45;
    }
    for (let i = rainRipples.length - 1; i >= 0; i--) {
      rainRipples[i].progress += dt / 0.85;
      if (rainRipples[i].progress >= 1) rainRipples.splice(i, 1);
    }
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
        const targetAngle = Math.atan2(dy, dx);
        dc.angle = lerpAngle(dc.angle, targetAngle, Math.min(1, dt * 26));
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
      dc.scale += (0.72 - dc.scale) * Math.min(1, dt * 15);
    }

    if (arrived) {
      dc.trayItem.landed = true;
      dc.trayItem.x = dc.trayItem.targetX;
      dc.trayItem.y = dc.trayItem.targetY;
      dc.trayItem.scaleX = 0.84;
      dc.trayItem.scaleY = 1.2;
      drivingCars.splice(i, 1);
      sound.playTrayLand();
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

function triggerSolverHint() {
  if (!state || state.status !== 'playing') return;
  const result = solveFromLiveState(state);
  if (result.solvable && result.solutionPath.length > 0) {
    hintCarId = result.solutionPath[0];
    const car = state.cars.find((c) => c.id === hintCarId);
    if (car && layout) {
      const r = getCarRect(layout, car);
      spawnFloatingText(r.cx, r.cy - 18, 'GỢI Ý!', '#fde68a');
    }
  } else {
    spawnFloatingText(layout.canvasWidth / 2, layout.boardY + 22, 'Không còn lời giải — bấm Chơi lại!', '#fda4af');
    sound.playBlockedHonk();
  }
}

function solveFromLiveState(liveState) {
  if (liveState.moves === 0 && currentLevelDef) {
    return solveLevel(currentLevelDef);
  }

  const visited = new Set();
  const queue = [{ s: liveState, path: [] }];
  let steps = 0;

  while (queue.length > 0 && steps < 15000) {
    queue.sort((a, b) => a.s.tray.length - b.s.tray.length);
    const { s, path } = queue.shift();
    steps++;

    const activeIds = s.cars.filter((c) => !c.removed).map((c) => c.id).sort();
    const key = `${activeIds.join(',')}|${s.tunnels.map((t) => t.spawnedCount).join(',')}|${s.tray.slice().sort().join(',')}`;
    if (visited.has(key)) continue;
    visited.add(key);

    for (const c of s.cars) {
      if (c.removed) continue;
      if (!checkCarPath(s, c.id).canExit) continue;

      const cloned = {
        ...s,
        tunnels: s.tunnels.map((t) => ({ ...t })),
        cars: s.cars.map((car) => ({ ...car })),
        tray: s.tray.slice(),
      };
      const res = applyMove(cloned, c.id);
      if (!res.ok) continue;
      const nextPath = [...path, c.id];
      if (cloned.status === 'won') return { solvable: true, solutionPath: nextPath };
      if (cloned.status === 'playing') queue.push({ s: cloned, path: nextPath });
    }
  }

  return { solvable: false, solutionPath: [] };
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
        <strong>${levelDef.name}</strong>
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
        <td>0${lvl.id}</td>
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
      sound.playFloorBell();
      floorBanner = {
        floorTag: `TẦNG ${currentLevelDef.id}`,
        title: currentLevelDef.name || `Màn ${currentLevelDef.id}`,
        progress: 0,
      };
    });
  }

  btnRestart.addEventListener('click', () => loadLevelObject(currentLevelDef, false));
  btnModalRestart.addEventListener('click', () => loadLevelObject(currentLevelDef, false));
  btnModalNext.addEventListener('click', () => {
    if (currentLevelIndex < levelsData.length - 1) {
      sound.playFloorBell();
      loadLevelByIndex(currentLevelIndex + 1);
    }
  });

  btnMute.addEventListener('click', () => {
    const muted = sound.toggleMute();
    btnMute.classList.toggle('muted', muted);
    btnMute.setAttribute('aria-pressed', String(muted));
  });

  btnHint.addEventListener('click', triggerSolverHint);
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
    if (e.key === 'h' || e.key === 'H') triggerSolverHint();
    if (e.key === 'Escape') closeDevDrawer();
  });
}

init();

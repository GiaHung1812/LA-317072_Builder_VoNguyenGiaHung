/**
 * Casual Night Cartoon Renderer for "Car Match".
 * Inspired by classic slotted-lane mobile puzzle visuals:
 * - Twilight cobble plaza + auto-tiled extruded concrete lane curbs
 * - 2.5D glossy cartoon cars with expressive windshield eyes
 * - Purple arched garage tunnels with crisp white counter pills
 * - Minimalist cream-bordered 7-slot tray with downward-facing cars & star bursts
 */

import { COLOR_PALETTE } from '../core/rules.js';
import { getTunnelSprite, getVehicleSprite } from './sprites.js';

const DIR_ANGLES = {
  U: -Math.PI / 2,
  D: Math.PI / 2,
  L: Math.PI,
  R: 0,
};

let cachedPatterns = null;

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawFourPointStar(ctx, cx, cy, outerR, innerR) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / 4;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

function createCobblePattern(ctx) {
  const tile = document.createElement('canvas');
  tile.width = 48;
  tile.height = 48;
  const tctx = tile.getContext('2d');

  tctx.fillStyle = '#474566';
  tctx.fillRect(0, 0, 48, 48);

  const bricks = [
    { x: 1, y: 1, w: 21, h: 13, c: '#545275' },
    { x: 25, y: 1, w: 22, h: 13, c: '#4f4d70' },
    { x: -10, y: 17, w: 21, h: 13, c: '#4d4b6e' },
    { x: 13, y: 17, w: 22, h: 13, c: '#565478' },
    { x: 37, y: 17, w: 21, h: 13, c: '#4d4b6d' },
    { x: 1, y: 33, w: 21, h: 13, c: '#525073' },
    { x: 25, y: 33, w: 22, h: 13, c: '#4e4c6f' },
  ];

  for (const b of bricks) {
    tctx.fillStyle = b.c;
    drawRoundedRect(tctx, b.x, b.y, b.w, b.h, 3);
    tctx.fill();
    tctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
    tctx.lineWidth = 1;
    tctx.stroke();
  }

  return ctx.createPattern(tile, 'repeat');
}

function createAsphaltPattern(ctx) {
  const tile = document.createElement('canvas');
  tile.width = 64;
  tile.height = 64;
  const tctx = tile.getContext('2d');

  tctx.fillStyle = '#262f4a';
  tctx.fillRect(0, 0, 64, 64);

  let seed = 7331;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < 90; i++) {
    tctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.03)' : 'rgba(10, 14, 28, 0.14)';
    tctx.fillRect(Math.floor(rand() * 64), Math.floor(rand() * 64), 2, 2);
  }

  return ctx.createPattern(tile, 'repeat');
}

function getPatterns(ctx) {
  if (cachedPatterns) return cachedPatterns;
  cachedPatterns = {
    plazaCobble: createCobblePattern(ctx),
    asphaltRoad: createAsphaltPattern(ctx),
  };
  return cachedPatterns;
}

export function computeLayout(canvasWidth, canvasHeight, rows, cols, traySize, hasSideOrTopExit = false) {
  const padX = 12;
  const padTop = 14;
  const padBottom = 14;
  const trayHeight = 76;
  const trayGap = 26;

  const availW = canvasWidth - padX * 2;
  const availH = canvasHeight - padTop - padBottom - trayHeight - trayGap;

  const roadMarginCells = hasSideOrTopExit ? 0.48 : 0.06;
  const cellSize = Math.floor(
    Math.min(
      availW / (cols + roadMarginCells * 2),
      availH / (rows + roadMarginCells * 2)
    )
  );

  const boardW = cellSize * cols;
  const boardH = cellSize * rows;
  const roadMargin = cellSize * roadMarginCells;

  const totalRoadW = boardW + roadMargin * 2;
  const totalRoadH = boardH + roadMargin * 2;

  const roadX = (canvasWidth - totalRoadW) / 2;
  const roadY = padTop + Math.max(6, (availH - totalRoadH) * 0.52);

  const boardX = roadX + roadMargin;
  const boardY = roadY + roadMargin;

  const trayW = Math.min(canvasWidth - padX * 2, Math.max(totalRoadW - 4, traySize * 48 + 24));
  const trayX = (canvasWidth - trayW) / 2;
  const trayY = Math.min(canvasHeight - trayHeight - 12, roadY + totalRoadH + trayGap);

  const slotPadX = 6;
  const slotW = (trayW - slotPadX * 2) / traySize;
  const slotH = trayHeight - 10;

  const slots = [];
  for (let i = 0; i < traySize; i++) {
    const sx = trayX + slotPadX + i * slotW;
    const sy = trayY + 5;
    slots.push({
      index: i,
      x: sx,
      y: sy,
      w: slotW,
      h: slotH,
      cx: sx + slotW / 2,
      cy: sy + slotH / 2,
    });
  }

  return {
    canvasWidth,
    canvasHeight,
    rows,
    cols,
    cellSize,
    roadX,
    roadY,
    roadW: totalRoadW,
    roadH: totalRoadH,
    roadMargin,
    boardX,
    boardY,
    boardW,
    boardH,
    trayX,
    trayY,
    trayW,
    trayH: trayHeight,
    slots,
  };
}

export function getCarRect(layout, car) {
  const { boardX, boardY, cellSize } = layout;
  const len = car.length || 2;
  const vertical = car.dir === 'U' || car.dir === 'D';
  const wCells = vertical ? 1 : len;
  const hCells = vertical ? len : 1;

  const x = boardX + car.col * cellSize;
  const y = boardY + car.row * cellSize;
  const w = wCells * cellSize;
  const h = hCells * cellSize;

  return {
    x,
    y,
    w,
    h,
    cx: x + w / 2,
    cy: y + h / 2,
    angle: DIR_ANGLES[car.dir] ?? 0,
  };
}

/**
 * Draws the sample-matched illustrated vehicle PNG sprite with aspect-preserving fit,
 * subtle hover lift, and clean direction arrow on Mystery '?' cars.
 */
export function drawCarSprite(ctx, {
  cx,
  cy,
  lengthPx,
  widthPx,
  angle,
  color,
  isMystery = false,
  isHovered = false,
  dimmed = false,
  scaleX = 1,
  scaleY = 1,
}) {
  const img = getVehicleSprite(color, isMystery);
  const hoverLift = isHovered && !dimmed ? -3 : 0;
  const effScaleX = dimmed ? scaleX * 0.94 : scaleX;
  const effScaleY = dimmed ? scaleY * 0.94 : scaleY;

  let drawW = lengthPx;
  let drawH = widthPx;
  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    const aspect = img.naturalWidth / img.naturalHeight;
    // Strictly respect allocated lengthPx / widthPx so adjacent cars keep clean breathing space
    const maxW = lengthPx;
    const maxH = widthPx;
    if (maxW / maxH > aspect) {
      drawH = maxH;
      drawW = drawH * aspect;
    } else {
      drawW = maxW;
      drawH = drawW / aspect;
    }
  }

  ctx.save();
  ctx.translate(cx, cy + hoverLift);
  ctx.rotate(angle);
  ctx.scale(effScaleX, effScaleY);
  if (dimmed) {
    ctx.globalAlpha = 0.42;
  }

  if (img) {
    ctx.save();
    ctx.shadowColor = isHovered && !dimmed ? 'rgba(255, 210, 63, 0.72)' : 'rgba(8, 12, 26, 0.42)';
    ctx.shadowBlur = isHovered && !dimmed ? 8 : 3;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = isHovered && !dimmed ? 4 : 2;
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  } else {
    const pal = COLOR_PALETTE[color] || COLOR_PALETTE.blue;
    ctx.fillStyle = isMystery ? '#64748b' : pal.fill;
    drawRoundedRect(ctx, -drawW / 2, -drawH / 2, drawW, drawH, 8);
    ctx.fill();
  }

  // Subtle golden front direction pointer for Mystery '?' cars (the '?' itself is on the sprite roof)
  if (isMystery) {
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = '#1e2742';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(drawW * 0.49, 0);
    ctx.lineTo(drawW * 0.37, -4.5);
    ctx.lineTo(drawW * 0.37, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Draws connected extruded sandstone concrete curbs for obstacle cells
 * so adjacent obstacles merge cleanly into U-shaped lane walls.
 */
function drawConnectedCurbs(ctx, layout, obstacles, blockerFlash) {
  const obsSet = new Map();
  for (const obs of obstacles) {
    obsSet.set(`${obs.row},${obs.col}`, obs);
  }

  const cs = layout.cellSize;
  const pad = Math.max(3, cs * 0.08);
  const depth = 6;

  // Pass 1: Soft shadow & 3D front bevel
  for (const obs of obstacles) {
    const hasN = obsSet.has(`${obs.row - 1},${obs.col}`);
    const hasS = obsSet.has(`${obs.row + 1},${obs.col}`);
    const hasW = obsSet.has(`${obs.row},${obs.col - 1}`);
    const hasE = obsSet.has(`${obs.row},${obs.col + 1}`);

    const x = layout.boardX + obs.col * cs + (hasW ? 0 : pad);
    const y = layout.boardY + obs.row * cs + (hasN ? 0 : pad);
    const w = cs - (hasW ? 0 : pad) - (hasE ? 0 : pad);
    const h = cs - (hasN ? 0 : pad) - (hasS ? 0 : pad);
    const r = !hasN && !hasS && !hasW && !hasE ? 9 : 7;

    if (!hasS) {
      ctx.fillStyle = 'rgba(10, 14, 28, 0.32)';
      drawRoundedRect(ctx, x, y + depth + 3, w, h, r);
      ctx.fill();

      const isFlashing = blockerFlash && blockerFlash.id === obs.id;
      ctx.fillStyle = isFlashing ? '#c42341' : '#8f776c';
      drawRoundedRect(ctx, x, y + depth, w, h, r);
      ctx.fill();
    }
  }

  // Pass 2: Seamless top sandstone face + inner panel accent
  for (const obs of obstacles) {
    const hasN = obsSet.has(`${obs.row - 1},${obs.col}`);
    const hasS = obsSet.has(`${obs.row + 1},${obs.col}`);
    const hasW = obsSet.has(`${obs.row},${obs.col - 1}`);
    const hasE = obsSet.has(`${obs.row},${obs.col + 1}`);

    const x = layout.boardX + obs.col * cs + (hasW ? 0 : pad);
    const y = layout.boardY + obs.row * cs + (hasN ? 0 : pad);
    const w = cs - (hasW ? 0 : pad) - (hasE ? 0 : pad);
    const h = cs - (hasN ? 0 : pad) - (hasS ? 0 : pad);
    const isFlashing = blockerFlash && blockerFlash.id === obs.id;

    ctx.fillStyle = isFlashing ? '#ff5c77' : '#cbb5a7';
    drawRoundedRect(ctx, x, y, w, h, 7);
    ctx.fill();

    // Subtle stone joint line / highlight
    ctx.fillStyle = isFlashing ? '#ff8ea1' : 'rgba(255, 248, 238, 0.24)';
    drawRoundedRect(ctx, x + 4, y + 3, Math.max(4, w - 8), Math.max(3, h * 0.22), 3);
    ctx.fill();

    // Outer edge contour only on exposed faces
    ctx.strokeStyle = isFlashing ? '#ff3b5c' : '#6c574e';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    if (!hasN) { ctx.moveTo(x + 4, y); ctx.lineTo(x + w - 4, y); }
    if (!hasS) { ctx.moveTo(x + 4, y + h); ctx.lineTo(x + w - 4, y + h); }
    if (!hasW) { ctx.moveTo(x, y + 4); ctx.lineTo(x, y + h - 4); }
    if (!hasE) { ctx.moveTo(x + w, y + 4); ctx.lineTo(x + w, y + h - 4); }
    ctx.stroke();
  }
}

/**
 * Draws the sample-matched concrete & traffic-light garage tunnel PNG sprite
 * with the live remaining queue count stamped cleanly inside the top header plate.
 */
function drawTunnel(ctx, x, y, s, tunnel, isFlashing) {
  const remaining = tunnel.queue.length - tunnel.spawnedCount;
  const img = getTunnelSprite();

  ctx.save();
  if (img && img.naturalWidth > 0) {
    const cx = x + s / 2;
    const cy = y + s / 2;
    const rot = (DIR_ANGLES[tunnel.dir] ?? Math.PI / 2) - Math.PI / 2;
    const aspect = img.naturalWidth / img.naturalHeight;
    const drawW = s * 0.96;
    const drawH = drawW / aspect;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.shadowColor = isFlashing ? 'rgba(255, 77, 109, 0.85)' : 'rgba(8, 12, 26, 0.45)';
    ctx.shadowBlur = isFlashing ? 10 : 5;
    ctx.shadowOffsetY = 3;
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();

    // Stamp live remaining count upright inside the top plate
    const plateOffset = drawH * 0.23;
    const tx = cx - Math.sin(rot) * plateOffset;
    const ty = cy - Math.cos(rot) * plateOffset;
    ctx.fillStyle = remaining > 0 ? '#ffffff' : '#94a3b8';
    ctx.font = `800 ${Math.max(12, Math.floor(s * 0.31))}px 'Baloo 2', 'Be Vietnam Pro', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(remaining), tx, ty + 0.5);
  } else {
    ctx.fillStyle = isFlashing ? '#ff5c77' : '#64748b';
    drawRoundedRect(ctx, x, y, s, s, 10);
    ctx.fill();
  }
  ctx.restore();
}

export function renderGame(ctx, layout, viewModel) {
  const {
    state,
    time,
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
  } = viewModel;

  const patterns = getPatterns(ctx);
  const W = layout.canvasWidth;
  const H = layout.canvasHeight;
  ctx.clearRect(0, 0, W, H);

  ctx.save();
  if (shakeOffset && (shakeOffset.x !== 0 || shakeOffset.y !== 0)) {
    ctx.translate(shakeOffset.x, shakeOffset.y);
  }

  // 1. Twilight Cobble Plaza + Lower Night Navy Road
  ctx.fillStyle = patterns.plazaCobble;
  ctx.fillRect(0, 0, W, H);

  const roadTopBoundary = layout.boardY + layout.boardH - 4;
  ctx.fillStyle = patterns.asphaltRoad;
  ctx.fillRect(0, roadTopBoundary, W, H - roadTopBoundary);

  // Horizontal sandstone curb line separating outer cobble from lower road (wide open across board)
  ctx.fillStyle = '#967f73';
  ctx.fillRect(0, roadTopBoundary - 2, layout.roadX + 4, 8);
  ctx.fillRect(layout.roadX + layout.roadW - 4, roadTopBoundary - 2, W - (layout.roadX + layout.roadW - 4), 8);
  ctx.fillStyle = '#cbb5a7';
  ctx.fillRect(0, roadTopBoundary - 6, layout.roadX + 4, 6);
  ctx.fillRect(layout.roadX + layout.roadW - 4, roadTopBoundary - 6, W - (layout.roadX + layout.roadW - 4), 6);

  // 2. Outer U-shaped Curb Wrapping Top & Sides (wide open bottom directly onto lower road!)
  ctx.save();
  const curbT = 7;
  // Left, Top, Right outer curb
  ctx.fillStyle = '#967f73';
  drawRoundedRect(ctx, layout.roadX - curbT, layout.roadY - curbT + 5, layout.roadW + curbT * 2, layout.roadH + curbT, 20);
  ctx.fill();

  ctx.fillStyle = '#cbb5a7';
  drawRoundedRect(ctx, layout.roadX - curbT, layout.roadY - curbT, layout.roadW + curbT * 2, layout.roadH + curbT, 20);
  ctx.fill();
  ctx.strokeStyle = '#6e5a50';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Inner seamless night navy asphalt covering the drive track + board
  ctx.fillStyle = patterns.asphaltRoad;
  drawRoundedRect(ctx, layout.roadX, layout.roadY, layout.roadW, layout.roadH + 14, 14);
  ctx.fill();
  ctx.restore();

  // 3. Subtle parking bay grid surface
  ctx.save();
  drawRoundedRect(ctx, layout.boardX, layout.boardY, layout.boardW, layout.boardH, 10);
  ctx.clip();
  for (let r = 0; r < layout.rows; r++) {
    for (let c = 0; c < layout.cols; c++) {
      const gx = layout.boardX + c * layout.cellSize;
      const gy = layout.boardY + r * layout.cellSize;
      ctx.fillStyle = (r + c) % 2 === 0 ? '#2e3857' : '#293350';
      ctx.fillRect(gx, gy, layout.cellSize, layout.cellSize);
    }
  }

  ctx.strokeStyle = 'rgba(245, 230, 211, 0.14)';
  ctx.lineWidth = 1.2;
  for (let r = 1; r < layout.rows; r++) {
    const y = layout.boardY + r * layout.cellSize;
    ctx.beginPath();
    ctx.moveTo(layout.boardX + 4, y);
    ctx.lineTo(layout.boardX + layout.boardW - 4, y);
    ctx.stroke();
  }
  for (let c = 1; c < layout.cols; c++) {
    const x = layout.boardX + c * layout.cellSize;
    ctx.beginPath();
    ctx.moveTo(x, layout.boardY + 4);
    ctx.lineTo(x, layout.boardY + layout.boardH - 4);
    ctx.stroke();
  }
  ctx.restore();

  // 4. Auto-tiled Connected Sandstone Curbs (obstacles)
  drawConnectedCurbs(ctx, layout, state.obstacles, blockerFlash);

  // 5. Purple Arched Garage Tunnels
  for (const tunnel of state.tunnels) {
    const tx = layout.boardX + tunnel.col * layout.cellSize + 3;
    const ty = layout.boardY + tunnel.row * layout.cellSize + 2;
    const ts = layout.cellSize - 6;
    const isFlashing = blockerFlash && blockerFlash.id === tunnel.id;
    drawTunnel(ctx, tx, ty, ts, tunnel, isFlashing);
  }

  // 6. Parked Illustrated Vehicles (with clean 22% inter-car gap)
  const carPad = Math.max(4, layout.cellSize * 0.11);
  const parkedCars = state.cars
    .filter((c) => !c.removed)
    .sort((a, b) => a.row - b.row);

  for (const car of parkedCars) {
    const rect = getCarRect(layout, car);
    const lenPx = (car.length || 1) * layout.cellSize - carPad * 2;
    const widPx = layout.cellSize - carPad * 2;

    let offsetX = 0;
    let offsetY = 0;
    let sx = 1;
    let sy = 1;

    if (bumpAnim && bumpAnim.carId === car.id) {
      const p = bumpAnim.progress;
      const lunge = Math.sin(p * Math.PI) * Math.min(12, layout.cellSize * 0.26);
      const shake = Math.sin(p * Math.PI * 5) * (1 - p) * 2.2;
      offsetX = Math.cos(rect.angle) * lunge - Math.sin(rect.angle) * shake;
      offsetY = Math.sin(rect.angle) * lunge + Math.cos(rect.angle) * shake;
      const sq = Math.sin(p * Math.PI) * 0.1;
      sx = 1 - sq;
      sy = 1 + sq;
    }

    const sp = spawnAnims.get(car.id);
    if (sp) {
      const ease = 1 - Math.pow(1 - sp.progress, 3);
      offsetX += sp.fromOffsetX * (1 - ease);
      offsetY += sp.fromOffsetY * (1 - ease);
      sx = sy = 0.72 + 0.28 * ease;
    }

    const rev = revealAnims.get(car.id);
    if (rev) {
      const pop = 1 + Math.sin(rev.progress * Math.PI) * 0.22;
      sx *= pop;
      sy *= pop;
    }

    const pathInfo = carPathInfo ? carPathInfo.get(car.id) : null;
    const isTurnReady = !pathInfo || pathInfo.canExit;

    drawCarSprite(ctx, {
      cx: rect.cx + offsetX,
      cy: rect.cy + offsetY,
      lengthPx: lenPx,
      widthPx: widPx,
      angle: rect.angle,
      color: car.color,
      isMystery: car.mystery && !car.revealed,
      isHovered: isTurnReady && hoveredCarId === car.id,
      dimmed: !isTurnReady,
      scaleX: sx,
      scaleY: sy,
      time,
    });

    if (blockerFlash && blockerFlash.id === car.id) {
      ctx.save();
      ctx.strokeStyle = '#ff4d6d';
      ctx.lineWidth = 3;
      drawRoundedRect(ctx, rect.x + 2, rect.y + 2, rect.w - 4, rect.h - 4, 11);
      ctx.stroke();
      ctx.restore();
    }
  }

  if (impactRing) {
    ctx.save();
    ctx.strokeStyle = `rgba(255, 77, 109, ${1 - impactRing.progress})`;
    ctx.lineWidth = 3 * (1 - impactRing.progress) + 1;
    ctx.beginPath();
    ctx.arc(impactRing.x, impactRing.y, 6 + impactRing.progress * 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 7. Minimalist 7-Slot Cream-Bordered Tray
  const effectiveTrayItems = visualTray.filter((item) => !item.popping && !item.willClear);
  const dangerZone = effectiveTrayItems.length >= layout.slots.length - 1 && state.status === 'playing';

  const bayOccupantByIndex = new Map();
  const landedCounts = new Map();
  for (const it of visualTray) {
    if (it.popping) continue;
    if (typeof it.slotIndex === 'number' && it.slotIndex >= 0) {
      bayOccupantByIndex.set(it.slotIndex, it);
    }
    if (it.landed && !it.willClear) {
      landedCounts.set(it.color, (landedCounts.get(it.color) || 0) + 1);
    }
  }

  ctx.save();
  ctx.fillStyle = 'rgba(10, 14, 28, 0.38)';
  drawRoundedRect(ctx, layout.trayX, layout.trayY + 4, layout.trayW, layout.trayH, 15);
  ctx.fill();

  ctx.fillStyle = dangerZone ? '#59283e' : '#252e47';
  drawRoundedRect(ctx, layout.trayX, layout.trayY, layout.trayW, layout.trayH, 15);
  ctx.fill();

  ctx.strokeStyle = dangerZone ? '#ff5c77' : '#f2dec8';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  layout.slots.forEach((slot, idx) => {
    const occupant = bayOccupantByIndex.get(idx);
    const isCommittedMatch = occupant && occupant.willClear;
    const isPairMatch =
      isCommittedMatch ||
      (occupant && occupant.landed && (landedCounts.get(occupant.color) || 0) === 2);

    if (isPairMatch) {
      ctx.save();
      ctx.fillStyle = 'rgba(255, 201, 60, 0.16)';
      drawRoundedRect(ctx, slot.x + 2, slot.y + 4, slot.w - 4, slot.h - 8, 8);
      ctx.fill();
      ctx.restore();
    }

    if (idx > 0) {
      ctx.strokeStyle = dangerZone ? 'rgba(255, 92, 119, 0.7)' : 'rgba(242, 222, 200, 0.85)';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(slot.x, layout.trayY + 12);
      ctx.lineTo(slot.x, layout.trayY + layout.trayH - 12);
      ctx.stroke();
    }
  });
  ctx.restore();

  // 8. Landed & Match-3 Bouncing Tray Cars (all facing DOWNWARD Math.PI / 2)
  for (const item of visualTray) {
    if (!item.landed) continue;
    const slot = layout.slots[0];
    const iconLen = Math.min(slot.h * 0.82, 54);
    const iconWid = Math.min(slot.w * 0.86, 46);

    let sx = item.scaleX ?? 1;
    let sy = item.scaleY ?? 1;
    let hopY = 0;
    if (item.popping) {
      const p = item.popProgress;
      // Cartoon bounce upward before popping with sparkle stars!
      hopY = -Math.sin(Math.min(1, p * 1.4) * Math.PI) * 10;
      const s = p < 0.38 ? 1 + (p / 0.38) * 0.25 : Math.max(0, 1.25 * (1 - (p - 0.38) / 0.62));
      sx = sy = s;
    }

    drawCarSprite(ctx, {
      cx: item.x,
      cy: item.y + hopY,
      lengthPx: iconLen,
      widthPx: iconWid,
      angle: Math.PI / 2,
      color: item.color,
      isMystery: false,
      scaleX: sx,
      scaleY: sy,
      time,
    });
  }

  // 9. Tire Drift Marks
  if (skidMarks && skidMarks.length > 0) {
    ctx.save();
    ctx.lineCap = 'round';
    for (const sm of skidMarks) {
      ctx.strokeStyle = sm.isCombo
        ? `rgba(255, 201, 60, ${sm.alpha * 0.5})`
        : `rgba(245, 230, 211, ${sm.alpha * 0.22})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(sm.x1, sm.y1);
      ctx.lineTo(sm.x2, sm.y2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 10. In-Flight Driving Cars
  for (const dc of drivingCars) {
    drawCarSprite(ctx, {
      cx: dc.x,
      cy: dc.y,
      lengthPx: dc.lengthPx,
      widthPx: dc.widthPx,
      angle: dc.angle,
      color: dc.color,
      isMystery: false,
      scaleX: dc.scale,
      scaleY: dc.scale,
      time,
    });
  }

  // 11. Shockwaves & Sparkle Particles (including 4-point cartoon stars!)
  if (shockwaves && shockwaves.length > 0) {
    ctx.save();
    for (const sw of shockwaves) {
      const alpha = Math.max(0, 1 - sw.progress);
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = alpha * 0.78;
      ctx.lineWidth = 3.5 * alpha + 1;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, 12 + sw.progress * sw.maxRadius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  for (const pt of particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, pt.alpha);
    ctx.fillStyle = pt.color;
    if (pt.shape === 'star') {
      drawFourPointStar(ctx, pt.x, pt.y, pt.size * 1.9, pt.size * 0.65);
    } else if (pt.shape === 'rect') {
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rot || 0);
      ctx.fillRect(-pt.size, -pt.size * 0.6, pt.size * 2, pt.size * 1.2);
    } else {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 12. Floating Popups
  for (const ft of floatingTexts) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, ft.alpha);
    ctx.font = `800 ${ft.fontSize ? ft.fontSize + 2 : 17}px 'Baloo 2', 'Be Vietnam Pro', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = '#1e2742';
    ctx.strokeText(ft.text, ft.x, ft.y);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  }

  // 13. Non-blocking Level Transition Banner
  if (floorBanner && floorBanner.progress < 1) {
    const p = floorBanner.progress;
    const alpha = p < 0.18 ? p / 0.18 : p > 0.72 ? (1 - p) / 0.28 : 1;
    const slideY = p < 0.18 ? (1 - p / 0.18) * 12 : 0;
    const cx = layout.canvasWidth / 2;
    const cy = layout.boardY + layout.boardH * 0.48 + slideY;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    const bw = Math.min(layout.canvasWidth - 48, 240);
    const bh = 48;
    ctx.fillStyle = 'rgba(22, 32, 66, 0.85)';
    drawRoundedRect(ctx, cx - bw / 2, cy - bh / 2 + 3, bw, bh, 999);
    ctx.fill();

    ctx.fillStyle = '#226ce0';
    drawRoundedRect(ctx, cx - bw / 2, cy - bh / 2, bw, bh, 999);
    ctx.fill();
    ctx.strokeStyle = '#ffc93c';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = `800 17px 'Baloo 2', 'Be Vietnam Pro', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(floorBanner.title, cx, cy + 1);
    ctx.restore();
  }

  ctx.restore();
}

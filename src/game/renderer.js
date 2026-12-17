/**
 * Rooftop Night Parking ("Bãi Đỗ Xe Sân Thượng") — High-Craft Illustrated Sprite + Dynamic Lighting Renderer.
 * Combines hand-inked unified 2-tile coupe sprites and weathered concrete/steel barriers
 * with real-time dynamic Canvas 2D headlight cones, crimson brake-light reflections,
 * warm tungsten tunnel light spill, rotating HVAC vents, sparse drizzle, and a 7-bay dock.
 */

import { COLOR_PALETTE } from '../core/rules.js';
import { getBarrierSprite, getVehicleSprite } from './sprites.js';

const DIR_ANGLES = {
  U: -Math.PI / 2,
  D: Math.PI / 2,
  L: Math.PI,
  R: 0,
};

let cachedPatterns = null;

function createNoisePattern(ctx, baseHex, specks) {
  const tile = document.createElement('canvas');
  tile.width = 64;
  tile.height = 64;
  const tctx = tile.getContext('2d');
  tctx.fillStyle = baseHex;
  tctx.fillRect(0, 0, 64, 64);

  let seed = 4242;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (const [color, count, size] of specks) {
    tctx.fillStyle = color;
    for (let i = 0; i < count; i++) {
      tctx.fillRect(Math.floor(rand() * 64), Math.floor(rand() * 64), size, size);
    }
  }
  return ctx.createPattern(tile, 'repeat');
}

function getPatterns(ctx) {
  if (cachedPatterns) return cachedPatterns;
  cachedPatterns = {
    rooftopVoid: createNoisePattern(ctx, '#0d1118', [
      ['rgba(255,255,255,0.024)', 55, 1],
      ['rgba(0,0,0,0.25)', 80, 1],
    ]),
    wetAsphalt: createNoisePattern(ctx, '#181d27', [
      ['rgba(255,255,255,0.045)', 92, 1],
      ['rgba(148,163,184,0.04)', 24, 2],
      ['rgba(0,0,0,0.24)', 105, 1],
    ]),
    concreteA: createNoisePattern(ctx, '#262d3b', [
      ['rgba(255,255,255,0.036)', 70, 1],
      ['rgba(0,0,0,0.14)', 75, 1],
    ]),
    concreteB: createNoisePattern(ctx, '#212734', [
      ['rgba(255,255,255,0.03)', 65, 1],
      ['rgba(0,0,0,0.16)', 80, 1],
    ]),
  };
  return cachedPatterns;
}

export function computeLayout(canvasWidth, canvasHeight, rows, cols, traySize) {
  const padX = 12;
  const padTop = 10;
  const padBottom = 12;
  const trayHeight = 86;
  const trayGap = 15;

  const availW = canvasWidth - padX * 2;
  const availH = canvasHeight - padTop - padBottom - trayHeight - trayGap;

  const roadMarginCells = 0.76;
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
  const roadY = padTop + Math.max(0, (availH - totalRoadH) / 2);

  const boardX = roadX + roadMargin;
  const boardY = roadY + roadMargin;

  const trayW = Math.min(canvasWidth - padX * 2, Math.max(totalRoadW - 4, traySize * 54 + 24));
  const trayX = (canvasWidth - trayW) / 2;
  const trayY = roadY + totalRoadH + trayGap;

  const slotGap = 7;
  const slotPad = 10;
  const slotTopPad = 15;
  const slotW = (trayW - slotPad * 2 - slotGap * (traySize - 1)) / traySize;
  const slotH = trayHeight - slotTopPad - 9;

  const slots = [];
  for (let i = 0; i < traySize; i++) {
    const sx = trayX + slotPad + i * (slotW + slotGap);
    const sy = trayY + slotTopPad;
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

function drawRooftopHVAC(ctx, x, y, size, time, phase = 0) {
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
  drawRoundedRect(ctx, x - size / 2 + 2, y - size / 2 + 4, size, size, 4);
  ctx.fill();

  ctx.fillStyle = '#303847';
  drawRoundedRect(ctx, x - size / 2, y - size / 2, size, size, 4);
  ctx.fill();
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  const r = size * 0.36;
  ctx.fillStyle = '#0d1118';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(time * 1.45 + phase);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(r - 1.5, 0);
    ctx.stroke();
  }
  ctx.restore();

  ctx.fillStyle = '#94a3b8';
  ctx.beginPath();
  ctx.arc(x, y, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawRooftopParapetSign(ctx, x, y, time, label = 'BÃI XE · 24H', variant = 'gold') {
  const isCrimson = variant === 'crimson';
  const flicker = 0.92 + 0.08 * Math.sin(time * 3.1 + (isCrimson ? 1.4 : 0));
  ctx.save();
  const glow = ctx.createRadialGradient(x, y, 2, x, y, 42);
  if (isCrimson) {
    glow.addColorStop(0, `rgba(239, 68, 68, ${0.34 * flicker})`);
    glow.addColorStop(0.55, `rgba(245, 158, 11, ${0.12 * flicker})`);
    glow.addColorStop(1, 'rgba(239, 68, 68, 0)');
  } else {
    glow.addColorStop(0, `rgba(250, 204, 21, ${0.28 * flicker})`);
    glow.addColorStop(0.55, `rgba(245, 158, 11, ${0.1 * flicker})`);
    glow.addColorStop(1, 'rgba(245, 158, 11, 0)');
  }
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, 42, 0, Math.PI * 2);
  ctx.fill();

  const w = 78;
  const h = 16;
  ctx.fillStyle = isCrimson ? '#221319' : '#181c26';
  drawRoundedRect(ctx, x - w / 2, y - h / 2, w, h, 4);
  ctx.fill();
  ctx.strokeStyle = isCrimson
    ? `rgba(248, 113, 113, ${0.9 * flicker})`
    : `rgba(250, 204, 21, ${0.88 * flicker})`;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = isCrimson
    ? `rgba(254, 240, 138, ${0.98 * flicker})`
    : `rgba(254, 240, 138, ${0.96 * flicker})`;
  ctx.font = `800 8.5px 'Be Vietnam Pro', sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y + 0.5);
  ctx.restore();
}

function drawCornerBeacon(ctx, x, y, time, phase = 0) {
  const pulse = 0.78 + 0.22 * Math.sin(time * 2.2 + phase);
  ctx.save();
  const glow = ctx.createRadialGradient(x, y, 1, x, y, 21);
  glow.addColorStop(0, `rgba(251, 191, 36, ${0.42 * pulse})`);
  glow.addColorStop(0.5, `rgba(245, 158, 11, ${0.14 * pulse})`);
  glow.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, 21, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.arc(x, y, 2.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Draws deep-below night rooftops with softly lit windows and moving distant avenue
 * traffic trails far below our elevated rooftop deck.
 */
function drawDeepNightCityscape(ctx, layout, time, bgTraffic) {
  const W = layout.canvasWidth;
  const H = layout.canvasHeight;

  ctx.save();

  // Deep lower avenue void far below the rooftop deck
  ctx.fillStyle = '#090c12';
  ctx.fillRect(0, 0, W, H);

  const leftGap = Math.max(12, layout.roadX);
  const rightStart = layout.roadX + layout.roadW;

  // Lower neighboring dark rooftops peeking around the outer perimeter
  const buildings = [
    { x: -12, y: 18, w: Math.max(46, leftGap + 14), h: 112 },
    { x: -8, y: 158, w: Math.max(42, leftGap + 10), h: 136 },
    { x: -10, y: 320, w: Math.max(44, leftGap + 12), h: 120 },
    { x: rightStart - 10, y: 24, w: Math.max(54, W - rightStart + 20), h: 128 },
    { x: rightStart - 8, y: 178, w: Math.max(50, W - rightStart + 18), h: 118 },
    { x: rightStart - 10, y: 322, w: Math.max(52, W - rightStart + 20), h: 130 },
  ];

  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    ctx.fillStyle = '#131823';
    drawRoundedRect(ctx, b.x, b.y, b.w, b.h, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    ctx.stroke();

    for (let wy = b.y + 12; wy < b.y + b.h - 14; wy += 16) {
      for (let wx = b.x + 10; wx < b.x + b.w - 10; wx += 14) {
        const hash = ((wx * 31 + wy * 17 + i * 13) % 11);
        if (hash < 4) continue;
        ctx.fillStyle =
          hash === 9
            ? 'rgba(253, 224, 71, 0.28)'
            : hash === 10
            ? 'rgba(125, 211, 252, 0.22)'
            : 'rgba(254, 243, 199, 0.14)';
        ctx.fillRect(wx, wy, 5, 3);
      }
    }
  }

  // Moving distant street traffic light-trails far below the tower!
  if (bgTraffic && bgTraffic.length > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const tr of bgTraffic) {
      const tailLen = tr.len;
      const grad = ctx.createLinearGradient(
        tr.x,
        tr.y,
        tr.x - tr.vx * tailLen,
        tr.y - tr.vy * tailLen
      );
      grad.addColorStop(0, tr.headColor);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tr.x, tr.y);
      ctx.lineTo(tr.x - tr.vx * tailLen, tr.y - tr.vy * tailLen);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore();
}

function drawRoadArrow(ctx, x, y, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = 'rgba(251, 191, 36, 0.28)';
  ctx.beginPath();
  ctx.moveTo(8, 0);
  ctx.lineTo(-4, -5.5);
  ctx.lineTo(-1.5, 0);
  ctx.lineTo(-4, 5.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawHeadlightCones(ctx, { cx, cy, halfL, halfW, angle, beamLength, intensity, coolXenon = false }) {
  if (beamLength <= 4 || intensity <= 0.01) return;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.globalCompositeOperation = 'lighter';

  const lampYOffsets = [-halfW * 0.54, halfW * 0.54];
  for (const ly of lampYOffsets) {
    const grad = ctx.createLinearGradient(halfL - 4, ly, halfL + beamLength, ly);
    if (coolXenon) {
      grad.addColorStop(0, `rgba(224, 242, 254, ${0.44 * intensity})`);
      grad.addColorStop(0.45, `rgba(125, 211, 252, ${0.15 * intensity})`);
      grad.addColorStop(1, 'rgba(125, 211, 252, 0)');
    } else {
      grad.addColorStop(0, `rgba(254, 243, 199, ${0.42 * intensity})`);
      grad.addColorStop(0.45, `rgba(253, 224, 71, ${0.15 * intensity})`);
      grad.addColorStop(1, 'rgba(253, 224, 71, 0)');
    }

    ctx.fillStyle = grad;
    const spread = Math.min(26, beamLength * 0.28 + 5);
    ctx.beginPath();
    ctx.moveTo(halfL - 4, ly - 3);
    ctx.lineTo(halfL + beamLength, ly - spread);
    ctx.lineTo(halfL + beamLength, ly + spread);
    ctx.lineTo(halfL - 4, ly + 3);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawBrakeLightGlow(ctx, { cx, cy, halfL, halfW, angle, intensity }) {
  if (intensity <= 0.01) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.globalCompositeOperation = 'lighter';

  const r = 16 + intensity * 18;
  for (const ly of [-halfW * 0.52, halfW * 0.52]) {
    const grad = ctx.createRadialGradient(-halfL, ly, 1, -halfL - 5, ly, r);
    grad.addColorStop(0, `rgba(255, 55, 75, ${0.58 * intensity})`);
    grad.addColorStop(0.5, `rgba(239, 68, 68, ${0.22 * intensity})`);
    grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(-halfL - 5, ly, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draws our high-craft illustrated coupe vehicle sprite with grounded nocturnal shadow,
 * subtle hover lift, purple underglow accent, and crimson-gold '?' medallion for Mystery cars.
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
  isHinted = false,
  scaleX = 1,
  scaleY = 1,
  time = 0,
}) {
  const img = getVehicleSprite(color, isMystery);
  const hoverLift = isHovered ? -2.5 : 0;

  // Preserve exact natural aspect ratio inside the allocated slot box (never squash mirrors/fenders!)
  let drawW = lengthPx;
  let drawH = widthPx;
  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    const aspect = img.naturalWidth / img.naturalHeight;
    // Allow slight generous width (+4px) so mirrors sit naturally inside the tile
    const maxW = lengthPx + 4;
    const maxH = widthPx + 5;
    if (maxW / maxH > aspect) {
      drawH = maxH;
      drawW = drawH * aspect;
    } else {
      drawW = maxW;
      drawH = drawW / aspect;
    }
  }

  // Subtle violet street underglow on Purple Midnight R34!
  if (!isMystery && color === 'purple') {
    ctx.save();
    ctx.translate(cx, cy + 4);
    ctx.rotate(angle);
    ctx.scale(scaleX, scaleY);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(168, 85, 247, 0.24)';
    drawRoundedRect(ctx, -drawW * 0.48, -drawH * 0.44, drawW * 0.96, drawH * 0.88, 12);
    ctx.fill();
    ctx.restore();
  }

  // Hint pulsing amber selection aura
  if (isHinted) {
    const pulse = 0.5 + 0.5 * Math.sin(time * 7);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.scale(scaleX, scaleY);
    ctx.strokeStyle = `rgba(251, 191, 36, ${0.75 + pulse * 0.25})`;
    ctx.lineWidth = 3.2;
    drawRoundedRect(ctx, -drawW / 2 - 4 - pulse * 2, -drawH / 2 - 3 - pulse * 2, drawW + 8 + pulse * 4, drawH + 6 + pulse * 4, 12);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(cx, cy + hoverLift);
  ctx.rotate(angle);
  ctx.scale(scaleX, scaleY);

  if (img) {
    // Grounded nocturnal contact shadow
    ctx.save();
    ctx.shadowColor = isHovered ? 'rgba(253, 224, 71, 0.48)' : 'rgba(2, 6, 14, 0.78)';
    ctx.shadowBlur = isHovered ? 14 : 9;
    ctx.shadowOffsetX = isHovered ? 0 : 2.5;
    ctx.shadowOffsetY = isHovered ? 4 : 5.5;
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  } else {
    // Fallback colored pill only during first millisecond before PNG finishes loading
    const pal = COLOR_PALETTE[color] || COLOR_PALETTE.blue;
    ctx.fillStyle = isMystery ? '#475569' : pal.fill;
    drawRoundedRect(ctx, -drawW / 2, -drawH / 2, drawW, drawH, 8);
    ctx.fill();
  }

  // Mystery '?' Overlay: subtle golden tie-straps + upright Hanko crimson-gold '?' seal + nose arrow
  if (isMystery) {
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(drawW * 0.46, 0);
    ctx.lineTo(drawW * 0.36, -5);
    ctx.lineTo(drawW * 0.36, 5);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.rotate(-angle);
    const pulse = 1 + 0.05 * Math.sin(time * 4.5);
    ctx.scale(pulse, pulse);
    const badgeR = Math.max(11, Math.min(14, drawH * 0.32));
    ctx.fillStyle = '#18141a';
    ctx.beginPath();
    ctx.arc(0, 0, badgeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    ctx.fillStyle = '#fde68a';
    ctx.font = `700 ${Math.floor(badgeR * 1.32)}px 'Space Grotesk', system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 1);
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Draws the hand-illustrated weathered concrete & riveted steel barrier sprite.
 */
function drawObstacle(ctx, x, y, s, isFlashing, time) {
  const img = getBarrierSprite();
  ctx.save();
  if (img) {
    ctx.shadowColor = isFlashing ? 'rgba(244, 63, 94, 0.85)' : 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = isFlashing ? 16 : 8;
    ctx.shadowOffsetX = 2;
    ctx.shadowOffsetY = 5;
    ctx.drawImage(img, x, y, s, s);

    // Subtle pulsing red glow over its two built-in corner beacons
    const pulse = 0.5 + 0.5 * Math.sin(time * 4);
    ctx.shadowBlur = 0;
    ctx.globalCompositeOperation = 'lighter';
    for (const [bx, by] of [[x + s * 0.14, y + s * 0.14], [x + s * 0.86, y + s * 0.86]]) {
      const g = ctx.createRadialGradient(bx, by, 1, bx, by, s * 0.2);
      g.addColorStop(0, `rgba(255, 65, 85, ${0.42 * pulse})`);
      g.addColorStop(1, 'rgba(255, 65, 85, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bx, by, s * 0.2, 0, Math.PI * 2);
      ctx.fill();
    }

    if (isFlashing) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = '#ff3b5c';
      ctx.lineWidth = 3;
      drawRoundedRect(ctx, x, y, s, s, 6);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = isFlashing ? '#ef4444' : '#475569';
    drawRoundedRect(ctx, x, y, s, s, 8);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draws an architectural weathered concrete + riveted steel garage ramp portal
 * matching the hand-illustrated barrier style, spilling warm tungsten light onto the deck.
 */
function drawTunnel(ctx, x, y, s, tunnel, isFlashing) {
  const remaining = tunnel.queue.length - tunnel.spawnedCount;
  const depth = 6;

  // Warm tungsten interior ramp light spilling out onto the wet concrete
  if (remaining > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    let lx = x + s / 2;
    let ly = y + s / 2;
    if (tunnel.dir === 'D') ly = y + s + 16;
    if (tunnel.dir === 'U') ly = y - 16;
    if (tunnel.dir === 'R') lx = x + s + 16;
    if (tunnel.dir === 'L') lx = x - 16;

    const spill = ctx.createRadialGradient(lx, ly, 4, lx, ly, s * 0.98);
    spill.addColorStop(0, 'rgba(251, 191, 36, 0.38)');
    spill.addColorStop(0.55, 'rgba(245, 158, 11, 0.12)');
    spill.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = spill;
    ctx.beginPath();
    ctx.arc(lx, ly, s * 0.98, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.62)';
  drawRoundedRect(ctx, x + 2.5, y + depth + 3, s, s, 8);
  ctx.fill();

  // Extruded concrete skirt
  ctx.fillStyle = isFlashing ? '#7f1d1d' : '#1b202b';
  drawRoundedRect(ctx, x, y + depth, s, s, 8);
  ctx.fill();

  // Weathered dark-concrete roof housing with crisp ink border (matches barrier art!)
  ctx.fillStyle = isFlashing ? '#b91c1c' : '#3d4554';
  drawRoundedRect(ctx, x, y, s, s, 8);
  ctx.fill();
  ctx.strokeStyle = '#0f131b';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Inner recessed riveted steel plate
  ctx.fillStyle = isFlashing ? '#991b1b' : '#2a3140';
  drawRoundedRect(ctx, x + 4, y + 4, s - 8, s - 8, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // 4 corner steel rivets matching prop_barrier.png
  ctx.fillStyle = '#94a3b8';
  for (const [rx, ry] of [[x + 7, y + 7], [x + s - 7, y + 7], [x + 7, y + s - 7], [x + s - 7, y + s - 7]]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Open ramp mouth + yellow safety clearance strip
  const mouth = Math.max(8, s * 0.22);
  const mouthGlow = remaining > 0 ? '#fbbf24' : '#334155';
  ctx.fillStyle = '#090c12';
  if (tunnel.dir === 'D') {
    drawRoundedRect(ctx, x + 5, y + s - mouth, s - 10, mouth + 2, 3);
    ctx.fill();
    ctx.fillStyle = mouthGlow;
    ctx.fillRect(x + 7, y + s - mouth, s - 14, 3);
  } else if (tunnel.dir === 'U') {
    drawRoundedRect(ctx, x + 5, y - 1, s - 10, mouth + 1, 3);
    ctx.fill();
    ctx.fillStyle = mouthGlow;
    ctx.fillRect(x + 7, y + mouth - 3, s - 14, 3);
  } else if (tunnel.dir === 'R') {
    drawRoundedRect(ctx, x + s - mouth, y + 5, mouth + 2, s - 10, 3);
    ctx.fill();
    ctx.fillStyle = mouthGlow;
    ctx.fillRect(x + s - mouth, y + 7, 3, s - 14);
  } else if (tunnel.dir === 'L') {
    drawRoundedRect(ctx, x - 1, y + 5, mouth + 1, s - 10, 3);
    ctx.fill();
    ctx.fillStyle = mouthGlow;
    ctx.fillRect(x + mouth - 3, y + 7, 3, s - 14);
  }

  // Illuminated counter badge
  const badgeR = Math.max(10, s * 0.26);
  const bcx = x + s / 2;
  const bcy = y + s / 2 - 1;
  ctx.fillStyle = remaining > 0 ? '#f59e0b' : '#475569';
  ctx.beginPath();
  ctx.arc(bcx, bcy, badgeR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fffbeb';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.fillStyle = remaining > 0 ? '#141821' : '#cbd5e1';
  ctx.font = `800 ${Math.max(12, Math.floor(badgeR * 1.25))}px 'Space Grotesk', system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(remaining), bcx, bcy + 0.5);
  ctx.restore();
}

export function renderGame(ctx, layout, viewModel) {
  const {
    state,
    time,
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
  } = viewModel;

  const patterns = getPatterns(ctx);
  ctx.clearRect(0, 0, layout.canvasWidth, layout.canvasHeight);

  ctx.save();
  if (shakeOffset && (shakeOffset.x !== 0 || shakeOffset.y !== 0)) {
    ctx.translate(shakeOffset.x, shakeOffset.y);
  }

  // 1. Living Deep-Below Night Cityscape & Distant Avenue Traffic
  drawDeepNightCityscape(ctx, layout, time, bgTraffic);

  // 2. Rooftop Concrete Parapet & Wet Midnight Asphalt Perimeter Track
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
  drawRoundedRect(ctx, layout.roadX, layout.roadY + 8, layout.roadW, layout.roadH, 24);
  ctx.fill();

  ctx.fillStyle = '#343d4e';
  drawRoundedRect(ctx, layout.roadX - 5, layout.roadY - 5, layout.roadW + 10, layout.roadH + 10, 26);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = patterns.wetAsphalt;
  drawRoundedRect(ctx, layout.roadX, layout.roadY, layout.roadW, layout.roadH, 21);
  ctx.fill();

  const wetSheen = ctx.createRadialGradient(
    layout.boardX + layout.boardW * 0.25,
    layout.boardY + layout.boardH * 0.2,
    20,
    layout.boardX + layout.boardW * 0.5,
    layout.boardY + layout.boardH * 0.5,
    layout.roadW * 0.78
  );
  wetSheen.addColorStop(0, 'rgba(253, 224, 71, 0.055)');
  wetSheen.addColorStop(0.55, 'rgba(148, 163, 184, 0.02)');
  wetSheen.addColorStop(1, 'rgba(0, 0, 0, 0.22)');
  ctx.fillStyle = wetSheen;
  drawRoundedRect(ctx, layout.roadX, layout.roadY, layout.roadW, layout.roadH, 21);
  ctx.fill();

  const inset = layout.roadMargin * 0.5;
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.3)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 11]);
  drawRoundedRect(
    ctx,
    layout.roadX + inset,
    layout.roadY + inset,
    layout.roadW - inset * 2,
    layout.roadH - inset * 2,
    15
  );
  ctx.stroke();
  ctx.setLineDash([]);

  drawRoadArrow(ctx, layout.roadX + inset, layout.boardY + layout.boardH * 0.45, Math.PI / 2);
  drawRoadArrow(ctx, layout.roadX + layout.roadW - inset, layout.boardY + layout.boardH * 0.45, Math.PI / 2);
  drawRoadArrow(ctx, layout.boardX + layout.boardW * 0.24, layout.roadY + layout.roadH - inset, 0);
  drawRoadArrow(ctx, layout.boardX + layout.boardW * 0.76, layout.roadY + layout.roadH - inset, Math.PI);

  // Painted Vietnamese asphalt exit stencil 'LỐI RA'
  const funnelCx = layout.boardX + layout.boardW / 2;
  ctx.fillStyle = 'rgba(254, 243, 199, 0.4)';
  ctx.font = `800 ${Math.max(9, Math.floor(layout.roadMargin * 0.28))}px 'Be Vietnam Pro', sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('LỐI RA', funnelCx, layout.roadY + layout.roadH - inset);

  const rampW = Math.max(50, layout.cellSize * 1.05);
  ctx.fillStyle = patterns.wetAsphalt;
  ctx.fillRect(funnelCx - rampW / 2, layout.roadY + layout.roadH - 4, rampW, 22);

  ctx.fillStyle = 'rgba(254, 243, 199, 0.65)';
  for (let i = -1; i <= 1; i++) {
    drawRoundedRect(ctx, funnelCx + i * 12 - 3.5, layout.roadY + layout.roadH + 1, 7, 10, 1.5);
    ctx.fill();
  }

  for (const side of [-1, 1]) {
    drawCornerBeacon(ctx, funnelCx + side * (rampW / 2 + 5), layout.roadY + layout.roadH + 4, time, side);
  }
  ctx.restore();

  // Rooftop HVAC Fans, Corner Beacons & Glowing Parapet Sign ('BÃI XE · 24H')
  const hvacSize = Math.max(16, Math.min(22, layout.roadMargin * 0.56));
  drawRooftopHVAC(ctx, layout.roadX - 2, layout.roadY + 22, hvacSize, time, 0);
  drawRooftopHVAC(ctx, layout.roadX + layout.roadW + 2, layout.roadY + 22, hvacSize, time, 1.7);
  drawRooftopParapetSign(ctx, layout.roadX + layout.roadW - 54, layout.roadY - 2, time, 'BÃI XE · 24H', 'gold');
  drawCornerBeacon(ctx, layout.roadX + 6, layout.roadY + 6, time, 0);
  drawCornerBeacon(ctx, layout.roadX + layout.roadW - 6, layout.roadY + 6, time, 1.1);
  drawCornerBeacon(ctx, layout.roadX + 6, layout.roadY + layout.roadH - 6, time, 2.2);
  drawCornerBeacon(ctx, layout.roadX + layout.roadW - 6, layout.roadY + layout.roadH - 6, time, 3.3);

  // 3. Inner Wet Slate-Concrete Parking Deck
  ctx.save();
  ctx.fillStyle = '#363f50';
  drawRoundedRect(ctx, layout.boardX - 5, layout.boardY - 5, layout.boardW + 10, layout.boardH + 10, 13);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  const cLen = 10;
  const bx1 = layout.boardX - 3.5, by1 = layout.boardY - 3.5;
  const bx2 = layout.boardX + layout.boardW + 3.5, by2 = layout.boardY + layout.boardH + 3.5;
  ctx.beginPath();
  ctx.moveTo(bx1 + 6, by1); ctx.lineTo(bx1 + 6 + cLen, by1);
  ctx.moveTo(bx2 - 6, by1); ctx.lineTo(bx2 - 6 - cLen, by1);
  ctx.moveTo(bx1 + 6, by2); ctx.lineTo(bx1 + 6 + cLen, by2);
  ctx.moveTo(bx2 - 6, by2); ctx.lineTo(bx2 - 6 - cLen, by2);
  ctx.stroke();

  ctx.save();
  drawRoundedRect(ctx, layout.boardX, layout.boardY, layout.boardW, layout.boardH, 9);
  ctx.clip();
  for (let r = 0; r < layout.rows; r++) {
    for (let c = 0; c < layout.cols; c++) {
      const gx = layout.boardX + c * layout.cellSize;
      const gy = layout.boardY + r * layout.cellSize;
      ctx.fillStyle = (r + c) % 2 === 0 ? patterns.concreteA : patterns.concreteB;
      ctx.fillRect(gx, gy, layout.cellSize, layout.cellSize);
    }
  }

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.13)';
  ctx.lineWidth = 1.2;
  for (let r = 1; r < layout.rows; r++) {
    const y = layout.boardY + r * layout.cellSize;
    ctx.beginPath();
    ctx.moveTo(layout.boardX + 3, y);
    ctx.lineTo(layout.boardX + layout.boardW - 3, y);
    ctx.stroke();
  }
  for (let c = 1; c < layout.cols; c++) {
    const x = layout.boardX + c * layout.cellSize;
    ctx.beginPath();
    ctx.moveTo(x, layout.boardY + 3);
    ctx.lineTo(x, layout.boardY + layout.boardH - 3);
    ctx.stroke();
  }

  if (rainRipples) {
    for (const rp of rainRipples) {
      ctx.strokeStyle = `rgba(186, 230, 253, ${(1 - rp.progress) * 0.22})`;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, 2 + rp.progress * 11, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
  ctx.restore();

  // 4. Illustrated Concrete & Steel Rooftop Barriers
  for (const obs of state.obstacles) {
    const ox = layout.boardX + obs.col * layout.cellSize + 3;
    const oy = layout.boardY + obs.row * layout.cellSize + 3;
    const os = layout.cellSize - 6;
    const isFlashing = blockerFlash && blockerFlash.id === obs.id;
    drawObstacle(ctx, ox, oy, os, isFlashing, time);
  }

  // 5. Garage Tunnels
  for (const tunnel of state.tunnels) {
    const tx = layout.boardX + tunnel.col * layout.cellSize + 3;
    const ty = layout.boardY + tunnel.row * layout.cellSize + 2;
    const ts = layout.cellSize - 6;
    const isFlashing = blockerFlash && blockerFlash.id === tunnel.id;
    drawTunnel(ctx, tx, ty, ts, tunnel, isFlashing);
  }

  // 6. GROUND LIGHTING PASS — Dynamic Headlights & Brake Reflections
  const carPad = Math.max(3, layout.cellSize * 0.08);
  const parkedCars = state.cars
    .filter((c) => !c.removed)
    .sort((a, b) => a.row - b.row);

  for (const car of parkedCars) {
    if (car.mystery && !car.revealed) continue;
    const rect = getCarRect(layout, car);
    const lenPx = (car.length || 2) * layout.cellSize - carPad * 2;
    const widPx = layout.cellSize - carPad * 2;
    const info = carPathInfo ? carPathInfo.get(car.id) : null;

    let beamLen = layout.cellSize * 0.35;
    let beamIntensity = 0.42;
    if (info && info.canExit) {
      beamLen = Math.min(layout.cellSize * 1.45, (info.stepsToEdge + 0.9) * layout.cellSize);
      beamIntensity = hoveredCarId === car.id ? 1.08 : 0.84;
    } else if (info && typeof info.stepsBeforeBlock === 'number') {
      beamLen = Math.min(layout.cellSize * 0.85, info.stepsBeforeBlock * layout.cellSize + layout.cellSize * 0.22);
      beamIntensity = 0.34;
    }

    drawHeadlightCones(ctx, {
      cx: rect.cx,
      cy: rect.cy,
      halfL: lenPx / 2,
      halfW: widPx / 2,
      angle: rect.angle,
      beamLength: beamLen,
      intensity: beamIntensity,
      coolXenon: car.color === 'blue',
    });

    const isBumping = bumpAnim && bumpAnim.carId === car.id;
    const brakeIntensity = isBumping ? 1.2 * Math.sin(bumpAnim.progress * Math.PI) + 0.35 : 0.22;
    drawBrakeLightGlow(ctx, {
      cx: rect.cx,
      cy: rect.cy,
      halfL: lenPx / 2,
      halfW: widPx / 2,
      angle: rect.angle,
      intensity: brakeIntensity,
    });
  }

  // 7. Parked Illustrated Vehicles
  for (const car of parkedCars) {
    const rect = getCarRect(layout, car);
    const lenPx = (car.length || 2) * layout.cellSize - carPad * 2;
    const widPx = layout.cellSize - carPad * 2;

    let offsetX = 0;
    let offsetY = 0;
    let sx = 1;
    let sy = 1;

    if (bumpAnim && bumpAnim.carId === car.id) {
      const p = bumpAnim.progress;
      const lunge = Math.sin(p * Math.PI) * Math.min(13, layout.cellSize * 0.28);
      const shake = Math.sin(p * Math.PI * 5) * (1 - p) * 2.2;
      offsetX = Math.cos(rect.angle) * lunge - Math.sin(rect.angle) * shake;
      offsetY = Math.sin(rect.angle) * lunge + Math.cos(rect.angle) * shake;
      const sq = Math.sin(p * Math.PI) * 0.08;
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

    drawCarSprite(ctx, {
      cx: rect.cx + offsetX,
      cy: rect.cy + offsetY,
      lengthPx: lenPx,
      widthPx: widPx,
      angle: rect.angle,
      color: car.color,
      isMystery: car.mystery && !car.revealed,
      isHovered: hoveredCarId === car.id,
      isHinted: hintCarId === car.id,
      scaleX: sx,
      scaleY: sy,
      time,
    });

    if (onboardingCarId === car.id && state.moves === 0) {
      const wave = (time * 1.15) % 1;
      ctx.save();
      ctx.strokeStyle = `rgba(253, 224, 71, ${(1 - wave) * 0.9})`;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(rect.cx, rect.cy, 10 + wave * 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (blockerFlash && blockerFlash.id === car.id) {
      ctx.save();
      ctx.strokeStyle = '#ff3b5c';
      ctx.lineWidth = 3.2;
      drawRoundedRect(ctx, rect.x + 2, rect.y + 2, rect.w - 4, rect.h - 4, 11);
      ctx.stroke();
      ctx.restore();
    }
  }

  if (impactRing) {
    ctx.save();
    ctx.strokeStyle = `rgba(255, 71, 87, ${1 - impactRing.progress})`;
    ctx.lineWidth = 3 * (1 - impactRing.progress) + 1;
    ctx.beginPath();
    ctx.arc(impactRing.x, impactRing.y, 6 + impactRing.progress * 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 8. 7-Bay Automated Parking Dock (01-07)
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
  ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
  drawRoundedRect(ctx, layout.trayX, layout.trayY + 6, layout.trayW, layout.trayH, 16);
  ctx.fill();

  ctx.fillStyle = dangerZone ? '#2c161b' : '#1e2431';
  drawRoundedRect(ctx, layout.trayX, layout.trayY, layout.trayW, layout.trayH, 16);
  ctx.fill();
  ctx.strokeStyle = dangerZone
    ? `rgba(244, 63, 94, ${0.65 + 0.35 * Math.sin(time * 9)})`
    : '#394357';
  ctx.lineWidth = dangerZone ? 2.6 : 1.8;
  ctx.stroke();

  layout.slots.forEach((slot, idx) => {
    const occupant = bayOccupantByIndex.get(idx);
    const isCommittedMatch = occupant && occupant.willClear;
    const isPairMatch =
      isCommittedMatch ||
      (occupant && occupant.landed && (landedCounts.get(occupant.color) || 0) === 2);
    const pal = occupant ? COLOR_PALETTE[occupant.color] : null;

    const ledX = slot.cx;
    const ledY = layout.trayY + 7.5;
    let ledColor = '#334155';
    if (dangerZone && !occupant) {
      ledColor = '#f43f5e';
    } else if (occupant && occupant.landed && pal) {
      ledColor = isPairMatch ? '#fde047' : pal.fill;
    }

    ctx.fillStyle = ledColor;
    drawRoundedRect(ctx, ledX - 8, ledY - 2, 16, 3.5, 2);
    ctx.fill();

    ctx.fillStyle = dangerZone ? '#331c22' : '#131822';
    drawRoundedRect(ctx, slot.x, slot.y, slot.w, slot.h, 9);
    ctx.fill();

    if (isPairMatch && pal) {
      ctx.strokeStyle = isCommittedMatch ? '#fde047' : pal.fill;
      ctx.lineWidth = isCommittedMatch ? 2.6 : 2.2;
      ctx.globalAlpha = 0.65 + 0.35 * Math.sin(time * (isCommittedMatch ? 12 : 6.5));
      drawRoundedRect(ctx, slot.x + 1, slot.y + 1, slot.w - 2, slot.h - 2, 8);
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    if (!occupant || !occupant.landed) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.28)';
      ctx.font = `700 11px 'Space Grotesk', monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`0${idx + 1}`, slot.cx, slot.cy + 1);
    }
  });
  ctx.restore();

  // 9. Landed & Popping Illustrated Tray Cars
  for (const item of visualTray) {
    if (!item.landed) continue;
    const slot = layout.slots[0];
    const iconLen = Math.min(slot.h * 0.88, 52);
    const iconWid = Math.min(slot.w * 0.78, 30);

    let sx = item.scaleX ?? 1;
    let sy = item.scaleY ?? 1;
    if (item.popping) {
      const p = item.popProgress;
      const s = p < 0.35 ? 1 + (p / 0.35) * 0.3 : Math.max(0, 1.3 * (1 - (p - 0.35) / 0.65));
      sx = sy = s;
    }

    drawCarSprite(ctx, {
      cx: item.x,
      cy: item.y,
      lengthPx: iconLen,
      widthPx: iconWid,
      angle: -Math.PI / 2,
      color: item.color,
      isMystery: false,
      scaleX: sx,
      scaleY: sy,
      time,
    });
  }

  // 10. Wet Drift Tire Trails on Perimeter Track
  if (skidMarks && skidMarks.length > 0) {
    ctx.save();
    ctx.lineCap = 'round';
    for (const sm of skidMarks) {
      ctx.strokeStyle = sm.isCombo
        ? `rgba(251, 191, 36, ${sm.alpha * 0.45})`
        : `rgba(148, 163, 184, ${sm.alpha * 0.25})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(sm.x1, sm.y1);
      ctx.lineTo(sm.x2, sm.y2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 10b. In-Flight Driving Illustrated Cars + Sweeping Volumetric Headlights
  for (const dc of drivingCars) {
    drawHeadlightCones(ctx, {
      cx: dc.x,
      cy: dc.y,
      halfL: (dc.lengthPx * dc.scale) / 2,
      halfW: (dc.widthPx * dc.scale) / 2,
      angle: dc.angle,
      beamLength: Math.max(60, layout.cellSize * 1.48),
      intensity: 1.25,
      coolXenon: dc.color === 'blue',
    });
    drawBrakeLightGlow(ctx, {
      cx: dc.x,
      cy: dc.y,
      halfL: (dc.lengthPx * dc.scale) / 2,
      halfW: (dc.widthPx * dc.scale) / 2,
      angle: dc.angle,
      intensity: 0.35,
    });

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

  // 11. Shockwave Rings (Match-3 & Combo energy wave!)
  if (shockwaves && shockwaves.length > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const sw of shockwaves) {
      const alpha = Math.max(0, 1 - sw.progress);
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = alpha * 0.72;
      ctx.lineWidth = 3.5 * alpha + 1;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, 12 + sw.progress * sw.maxRadius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 11b. Particles
  for (const pt of particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, pt.alpha);
    ctx.fillStyle = pt.color;
    if (pt.shape === 'rect') {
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

  // 12. Sparse Night Drizzle Streaks
  if (rainDrops) {
    ctx.save();
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const rd of rainDrops) {
      ctx.moveTo(rd.x, rd.y);
      ctx.lineTo(rd.x - 3.5, rd.y + rd.len);
    }
    ctx.stroke();
    ctx.restore();
  }

  // 13. Floating Feedback Popups
  for (const ft of floatingTexts) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, ft.alpha);
    ctx.font = `800 ${ft.fontSize || 15}px 'Space Grotesk', system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = 'rgba(9, 12, 18, 0.92)';
    ctx.strokeText(ft.text, ft.x, ft.y);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  }

  // 14. Banner Chuyển Tầng Thang Máy Việt Nam (không chặn thao tác)
  if (floorBanner && floorBanner.progress < 1) {
    const p = floorBanner.progress;
    const alpha = p < 0.18 ? p / 0.18 : p > 0.72 ? (1 - p) / 0.28 : 1;
    const slideY = p < 0.18 ? (1 - p / 0.18) * 14 : 0;
    const cx = layout.canvasWidth / 2;
    const cy = layout.boardY + layout.boardH * 0.48 + slideY;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    const bw = Math.min(layout.canvasWidth - 40, 260);
    const bh = 56;
    ctx.fillStyle = 'rgba(14, 18, 26, 0.92)';
    drawRoundedRect(ctx, cx - bw / 2, cy - bh / 2, bw, bh, 12);
    ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.fillStyle = '#fde68a';
    ctx.font = `800 10px 'Be Vietnam Pro', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`SÂN THƯỢNG · ${floorBanner.floorTag}`, cx, cy - 11);

    ctx.fillStyle = '#f8fafc';
    ctx.font = `800 15px 'Be Vietnam Pro', system-ui, sans-serif`;
    ctx.fillText(floorBanner.title, cx, cy + 9);
    ctx.restore();
  }

  ctx.restore();
}

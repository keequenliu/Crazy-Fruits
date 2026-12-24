import type Phaser from 'phaser';
import { ALL_FRUITS, BOMB_RADIUS } from '../../shared/config/game';

type Ctx = CanvasRenderingContext2D;

const TAU = Math.PI * 2;
/** 贴图边长相对半径的倍数，给叶子和柄留空。与 tools/art/fruits.glsl 的取景范围一致。 */
export const FRUIT_TEXTURE_RATIO = 2.6;
export const SPLAT_COUNT = 4;
export const artKey = (name: string) => `art-${name}`;

function circle(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
}

/** 可重复的伪随机，保证每次启动画出同样的图形。 */
function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

function heartPath(ctx: Ctx, r: number): void {
  ctx.beginPath();
  ctx.moveTo(0, r * 0.9);
  ctx.bezierCurveTo(-r * 1.55, -r * 0.1, -r * 0.8, -r * 1.2, 0, -r * 0.42);
  ctx.bezierCurveTo(r * 0.8, -r * 1.2, r * 1.55, -r * 0.1, 0, r * 0.9);
}

function drawHeart(ctx: Ctx, r: number, full: boolean): void {
  heartPath(ctx, r);
  if (full) {
    const g = ctx.createRadialGradient(-r * 0.35, -r * 0.45, r * 0.05, 0, 0, r * 1.25);
    g.addColorStop(0, '#ff9aa8');
    g.addColorStop(0.35, '#ff3355');
    g.addColorStop(1, '#a30628');
    ctx.fillStyle = g;
  } else ctx.fillStyle = 'rgba(20,8,4,0.5)';
  ctx.fill();
  ctx.lineWidth = r * 0.16;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = full ? '#fff3e0' : 'rgba(255,243,224,0.4)';
  ctx.stroke();
  if (!full) return;
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.45, -r * 0.42, r * 0.2, r * 0.12, -0.7, 0, TAU);
  ctx.fill();
}

/** 汁液溅在墙上：中间一滩，四周放射的长条和水滴。白色出图，用时染成果汁色。 */
function drawSplat(ctx: Ctx, r: number, seed: number): void {
  const rnd = seeded(seed * 7919 + 17);
  const n = 26;
  const pts = Array.from({ length: n }, (_, i) => {
    const long = rnd() < 0.34 ? 0.26 + rnd() * 0.34 : 0;
    return { a: ((i + rnd() * 0.5) / n) * TAU, d: r * (0.36 + rnd() * 0.12 + long) };
  });
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % n];
    const mid = (p.a + (q.a < p.a ? q.a + TAU : q.a)) / 2;
    const inner = Math.min(p.d, q.d) * 0.72;
    if (i === 0) ctx.moveTo(Math.cos(p.a) * p.d, Math.sin(p.a) * p.d);
    ctx.quadraticCurveTo(Math.cos(mid) * inner, Math.sin(mid) * inner, Math.cos(q.a) * q.d, Math.sin(q.a) * q.d);
  });
  ctx.fill();
  for (const p of pts) {
    if (p.d < r * 0.6) continue;
    circle(ctx, Math.cos(p.a) * p.d, Math.sin(p.a) * p.d, r * (0.035 + rnd() * 0.035));
    ctx.fill();
  }
  for (let i = 0; i < 20; i++) {
    const a = rnd() * TAU;
    const d = r * (0.62 + rnd() * 0.36);
    const s = r * (0.012 + rnd() * rnd() * 0.06);
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * d, Math.sin(a) * d, s * (1.2 + rnd()), s, a, 0, TAU);
    ctx.fill();
  }
  // 深浅变化，看起来有厚度。
  ctx.globalCompositeOperation = 'source-atop';
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.75);
  g.addColorStop(0, 'rgba(120,120,120,0.30)');
  g.addColorStop(0.6, 'rgba(180,180,180,0.10)');
  g.addColorStop(1, 'rgba(110,110,110,0.25)');
  ctx.fillStyle = g;
  ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.globalCompositeOperation = 'source-over';
}

function drawGlow(ctx: Ctx, r: number): void {
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(-r, -r, r * 2, r * 2);
}

/** 切开瞬间沿刀口的一道亮光。 */
function drawCut(ctx: Ctx, w: number, h: number): void {
  const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.5, 'rgba(255,255,255,1)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-w / 2, 0);
  ctx.quadraticCurveTo(0, -h / 2, w / 2, 0);
  ctx.quadraticCurveTo(0, h / 2, -w / 2, 0);
  ctx.fill();
}

function drawRing(ctx: Ctx, r: number): void {
  const g = ctx.createRadialGradient(0, 0, r * 0.62, 0, 0, r);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.75, 'rgba(255,255,255,0.9)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  circle(ctx, 0, 0, r);
  ctx.fill();
}

function drawRays(ctx: Ctx, r: number): void {
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r, a, a + TAU / 28);
    ctx.fill();
  }
}

function drawPetal(ctx: Ctx, r: number): void {
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(-r, 0);
  ctx.quadraticCurveTo(-r * 0.1, -r * 0.8, r, 0);
  ctx.quadraticCurveTo(-r * 0.1, r * 0.8, -r, 0);
  ctx.fill();
}

/** 把渲染好的水果按当前画面倍率缩成贴图，再加上界面和特效用的小图形。 */
export function createTextures(textures: Phaser.Textures.TextureManager, scale: number): void {
  const make = (key: string, w: number, h: number, draw: (ctx: Ctx) => void) => {
    const tex = textures.createCanvas(key, Math.ceil(w * scale), Math.ceil(h * scale));
    if (!tex) throw new Error(`无法创建贴图 ${key}`);
    const ctx = tex.getContext();
    ctx.scale(scale, scale);
    ctx.translate(w / 2, h / 2);
    draw(ctx);
    tex.refresh();
  };
  /** 图里依次是整个、上半、下半三格。 */
  const cut = (name: string, radius: number, keys: readonly string[]) => {
    const sheet = textures.get(artKey(name)).getSourceImage() as HTMLImageElement;
    const cell = sheet.height;
    const size = radius * FRUIT_TEXTURE_RATIO;
    keys.forEach((key, i) =>
      make(key, size, size, (ctx) => {
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(sheet, i * cell, 0, cell, cell, -size / 2, -size / 2, size, size);
      }),
    );
    textures.remove(artKey(name));
  };
  for (const f of ALL_FRUITS) cut(f.key, f.radius, [f.key, `${f.key}-top`, `${f.key}-bottom`]);
  cut('bomb', BOMB_RADIUS, ['bomb']);

  make('heart', 72, 72, (c) => drawHeart(c, 27, true));
  make('heart-empty', 72, 72, (c) => drawHeart(c, 27, false));
  for (let i = 0; i < SPLAT_COUNT; i++) make(`splat-${i}`, 320, 320, (c) => drawSplat(c, 155, i + 1));
  make('drop', 32, 32, (c) => {
    c.fillStyle = '#ffffff';
    circle(c, 0, 0, 13);
    c.fill();
    c.fillStyle = 'rgba(90,90,90,0.35)';
    circle(c, 3, 4, 9);
    c.fill();
    c.fillStyle = '#ffffff';
    circle(c, -4, -4, 4);
    c.fill();
  });
  make('glow', 256, 256, (c) => drawGlow(c, 128));
  make('cut', 512, 40, (c) => drawCut(c, 512, 34));
  make('ring', 320, 320, (c) => drawRing(c, 158));
  make('rays', 512, 512, (c) => drawRays(c, 256));
  make('petal', 40, 40, (c) => drawPetal(c, 17));
}

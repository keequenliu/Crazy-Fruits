import type Phaser from 'phaser';
import { ALL_FRUITS, BOMB_RADIUS } from '../../shared/config/game';

type Ctx = CanvasRenderingContext2D;

/** 所有图形在启动时用代码画成贴图，按渲染倍率出图，因此 4K 下同样清晰。 */
const TAU = Math.PI * 2;
/** 贴图边长相对半径的倍数，给叶子和描边留空。 */
export const FRUIT_TEXTURE_RATIO = 2.6;

interface Look {
  light: string;
  base: string;
  dark: string;
  outline: string;
  /** 切面：果皮内层、果肉、果心。 */
  rim: string;
  flesh: string;
  core: string;
  seed?: string;
  detail(ctx: Ctx, r: number): void;
}

function circle(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
}

function leaf(ctx: Ctx, r: number, color = '#4caf3a'): void {
  ctx.strokeStyle = '#6b4423';
  ctx.lineWidth = r * 0.09;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.82);
  ctx.quadraticCurveTo(r * 0.02, -r * 1.05, r * 0.1, -r * 1.14);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(r * 0.06, -r * 0.95);
  ctx.quadraticCurveTo(r * 0.28, -r * 1.28, r * 0.62, -r * 1.06);
  ctx.quadraticCurveTo(r * 0.38, -r * 0.8, r * 0.06, -r * 0.95);
  ctx.fill();
}

function dots(ctx: Ctx, r: number, color: string, size: number, count: number): void {
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    // 黄金角分布，均匀且每次结果一致。
    const a = i * 2.39996;
    const d = r * 0.88 * Math.sqrt((i + 0.5) / count);
    circle(ctx, Math.cos(a) * d, Math.sin(a) * d, size);
    ctx.fill();
  }
}

/** 特殊水果上的图案。 */
function emblem(ctx: Ctx, r: number, symbol: string): void {
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.font = `bold ${r * 0.95}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol, 0, r * 0.08);
}

const LOOKS: Record<string, Look> = {
  watermelon: {
    light: '#7ddc5a', base: '#3fae3c', dark: '#1f7a2c', outline: '#125221',
    rim: '#e9f8c8', flesh: '#ff5160', core: '#ff7a80', seed: '#3a1c1c',
    detail(ctx, r) {
      ctx.strokeStyle = 'rgba(12,82,30,0.75)';
      ctx.lineWidth = r * 0.13;
      for (const k of [-0.72, -0.28, 0.28, 0.72]) {
        ctx.beginPath();
        for (let i = 0; i <= 16; i++) {
          const a = -Math.PI / 2 + (i / 16) * Math.PI;
          const x = Math.cos(a) * r * k + (i % 2 ? 1 : -1) * r * 0.045;
          ctx.lineTo(x, Math.sin(a) * r);
        }
        ctx.stroke();
      }
    },
  },
  orange: {
    light: '#ffc65c', base: '#ff9a1f', dark: '#e06a00', outline: '#a84a00',
    rim: '#fff0cf', flesh: '#ffab2e', core: '#ffe2a6',
    detail(ctx, r) {
      dots(ctx, r, 'rgba(190,80,0,0.28)', r * 0.03, 46);
      leaf(ctx, r);
    },
  },
  apple: {
    light: '#ff8273', base: '#ec2f3b', dark: '#a80f28', outline: '#6e0a1b',
    rim: '#ffd9c9', flesh: '#fff3cf', core: '#f3dc98', seed: '#5b3216',
    detail(ctx, r) {
      ctx.fillStyle = 'rgba(90,8,20,0.45)';
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.8, r * 0.3, r * 0.1, 0, 0, TAU);
      ctx.fill();
      leaf(ctx, r);
    },
  },
  golden: {
    light: '#fffbd0', base: '#ffd23c', dark: '#d98a00', outline: '#8a5200',
    rim: '#fff3b0', flesh: '#ffe680', core: '#ffffff',
    detail(ctx, r) {
      // 白色星形高光，和橙子、柠檬区分开。
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU - Math.PI / 2;
        const d = r * (i % 2 ? 0.2 : 0.48);
        ctx.lineTo(Math.cos(a) * d + r * 0.08, Math.sin(a) * d + r * 0.12);
      }
      ctx.fill();
      leaf(ctx, r);
    },
  },
  freeze: {
    light: '#ffffff', base: '#7fd8ff', dark: '#2a86c8', outline: '#14507e',
    rim: '#e8faff', flesh: '#b9f1ff', core: '#ffffff',
    detail: (ctx, r) => emblem(ctx, r, '❄'),
  },
  storm: {
    light: '#ffd0f2', base: '#ff6ac8', dark: '#b01f86', outline: '#6d0f52',
    rim: '#ffe3f6', flesh: '#ff9ade', core: '#ffffff',
    detail: (ctx, r) => emblem(ctx, r, '⚡'),
  },
  double: {
    light: '#e6d4ff', base: '#a06bff', dark: '#5a2bc0', outline: '#35157d',
    rim: '#f0e6ff', flesh: '#c7a6ff', core: '#ffffff',
    detail: (ctx, r) => emblem(ctx, r, '×2'),
  },
  giant: {
    light: '#ff8f8a', base: '#e0283f', dark: '#8f0f2a', outline: '#5a0719',
    rim: '#ffe6c9', flesh: '#ff3d5c', core: '#ffd0d6', seed: '#8a0f2a',
    detail(ctx, r) {
      ctx.fillStyle = '#b3172f';
      ctx.beginPath();
      for (const [x, y] of [[-0.24, -0.86], [-0.34, -1.2], [-0.1, -1.02], [0, -1.24], [0.1, -1.02], [0.34, -1.2], [0.24, -0.86]]) {
        ctx.lineTo(x * r, y * r);
      }
      ctx.fill();
    },
  },
  peach: {
    light: '#ffe0bd', base: '#ffa98a', dark: '#ee6a72', outline: '#a83e4c',
    rim: '#ffb59a', flesh: '#ffd894', core: '#a8562f',
    detail(ctx, r) {
      ctx.strokeStyle = 'rgba(200,70,85,0.6)';
      ctx.lineWidth = r * 0.06;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.92);
      ctx.quadraticCurveTo(-r * 0.42, -r * 0.1, -r * 0.08, r * 0.8);
      ctx.stroke();
      leaf(ctx, r, '#5fbf4a');
    },
  },
  lemon: {
    light: '#fff79a', base: '#ffe02e', dark: '#e2ae00', outline: '#977200',
    rim: '#fffbd9', flesh: '#fff06a', core: '#fffce0',
    detail(ctx, r) {
      dots(ctx, r, 'rgba(180,135,0,0.25)', r * 0.03, 34);
      leaf(ctx, r);
    },
  },
  kiwi: {
    light: '#c29a5e', base: '#93693a', dark: '#634220', outline: '#3d2812',
    rim: '#c8e98a', flesh: '#86cf35', core: '#f4f8d6', seed: '#1f2410',
    detail(ctx, r) {
      ctx.strokeStyle = 'rgba(50,30,10,0.35)';
      ctx.lineWidth = r * 0.025;
      for (let i = 0; i < 60; i++) {
        const a = i * 2.39996;
        const d = r * 0.85 * Math.sqrt((i + 0.5) / 60);
        const x = Math.cos(a) * d;
        const y = Math.sin(a) * d;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + r * 0.05, y + r * 0.08);
        ctx.stroke();
      }
    },
  },
};

function drawWhole(ctx: Ctx, r: number, look: Look): void {
  const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
  g.addColorStop(0, look.light);
  g.addColorStop(0.55, look.base);
  g.addColorStop(1, look.dark);
  circle(ctx, 0, 0, r * 0.97);
  ctx.fillStyle = g;
  ctx.fill();
  look.detail(ctx, r);
  circle(ctx, 0, 0, r * 0.97);
  ctx.strokeStyle = look.outline;
  ctx.lineWidth = r * 0.07;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.42, -r * 0.48, r * 0.24, r * 0.13, -0.7, 0, TAU);
  ctx.fill();
}

/** 半个水果：side 为 -1 是上半，1 是下半；切面朝向切口。 */
function drawHalf(ctx: Ctx, r: number, look: Look, side: -1 | 1): void {
  const box = r * FRUIT_TEXTURE_RATIO;
  ctx.save();
  ctx.beginPath();
  ctx.rect(-box / 2, side < 0 ? -box / 2 : 0, box, box / 2);
  ctx.clip();
  drawWhole(ctx, r, look);
  ctx.restore();

  const face = (k: number, color: string) => {
    ctx.beginPath();
    ctx.ellipse(0, 0, r * k, r * 0.36 * k, 0, 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
  };
  face(1, look.outline);
  face(0.94, look.rim);
  face(0.82, look.flesh);
  face(0.26, look.core);
  if (look.seed) {
    ctx.fillStyle = look.seed;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU + 0.2;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * r * 0.52, Math.sin(a) * r * 0.19, r * 0.045, r * 0.03, a, 0, TAU);
      ctx.fill();
    }
  }
}

function drawBomb(ctx: Ctx, r: number): void {
  const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.05, 0, 0, r);
  g.addColorStop(0, '#8d94a8');
  g.addColorStop(0.35, '#3d4254');
  g.addColorStop(1, '#14161f');
  ctx.strokeStyle = '#d9a35b';
  ctx.lineWidth = r * 0.12;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.95);
  ctx.quadraticCurveTo(r * 0.1, -r * 1.25, r * 0.4, -r * 1.16);
  ctx.stroke();
  ctx.fillStyle = '#2a2d3a';
  ctx.fillRect(-r * 0.24, -r * 1.08, r * 0.48, r * 0.24);
  circle(ctx, 0, 0, r * 0.95);
  ctx.fillStyle = g;
  ctx.fill();
  // 红圈和叉号：远看也能和水果分清。
  ctx.strokeStyle = '#ff3b3b';
  ctx.lineWidth = r * 0.1;
  ctx.stroke();
  ctx.lineWidth = r * 0.17;
  const k = r * 0.32;
  ctx.beginPath();
  ctx.moveTo(-k, -k);
  ctx.lineTo(k, k);
  ctx.moveTo(k, -k);
  ctx.lineTo(-k, k);
  ctx.stroke();
}

function drawHeart(ctx: Ctx, r: number, fill: string, stroke: string): void {
  ctx.beginPath();
  ctx.moveTo(0, r * 0.85);
  ctx.bezierCurveTo(-r * 1.4, -r * 0.1, -r * 0.7, -r * 1.1, 0, -r * 0.35);
  ctx.bezierCurveTo(r * 0.7, -r * 1.1, r * 1.4, -r * 0.1, 0, r * 0.85);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = r * 0.14;
  ctx.stroke();
}

function drawSplat(ctx: Ctx, r: number): void {
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  const n = 22;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU;
    const d = r * (i % 2 ? 0.42 : 0.62 + 0.14 * Math.sin(i * 5.3));
    ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d);
  }
  ctx.fill();
  for (let i = 0; i < 9; i++) {
    const a = i * 2.39996;
    circle(ctx, Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82, r * (0.04 + 0.05 * ((i * 7) % 3)));
    ctx.fill();
  }
}

function drawBackground(ctx: Ctx, w: number, h: number): void {
  const g = ctx.createRadialGradient(w / 2, h * 0.45, h * 0.1, w / 2, h * 0.5, w * 0.62);
  g.addColorStop(0, '#1fa3a8');
  g.addColorStop(0.6, '#137487');
  g.addColorStop(1, '#0b3b4a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  const rays = 18;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * TAU;
    ctx.beginPath();
    ctx.moveTo(w / 2, h * 0.46);
    ctx.lineTo(w / 2 + Math.cos(a) * w, h * 0.46 + Math.sin(a) * w);
    ctx.lineTo(w / 2 + Math.cos(a + TAU / rays / 2) * w, h * 0.46 + Math.sin(a + TAU / rays / 2) * w);
    ctx.fill();
  }
  // 四角的叶子，把视线收到中间。
  const corner = (x: number, y: number, base: number) => {
    for (let i = 0; i < 5; i++) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(base + (i - 2) * 0.36);
      ctx.fillStyle = i % 2 ? '#0f5f4a' : '#14775a';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(h * 0.13, -h * 0.07, h * 0.29, 0);
      ctx.quadraticCurveTo(h * 0.13, h * 0.07, 0, 0);
      ctx.fill();
      ctx.restore();
    }
  };
  corner(0, 0, Math.PI / 4);
  corner(w, 0, (Math.PI * 3) / 4);
  corner(0, h, -Math.PI / 4);
  corner(w, h, (-Math.PI * 3) / 4);
}

export function createTextures(textures: Phaser.Textures.TextureManager, scale: number): void {
  const make = (key: string, w: number, h: number, centered: boolean, draw: (ctx: Ctx) => void) => {
    const tex = textures.createCanvas(key, Math.ceil(w * scale), Math.ceil(h * scale));
    if (!tex) throw new Error(`无法创建贴图 ${key}`);
    const ctx = tex.getContext();
    ctx.scale(scale, scale);
    if (centered) ctx.translate(w / 2, h / 2);
    draw(ctx);
    tex.refresh();
  };
  for (const f of ALL_FRUITS) {
    const size = f.radius * FRUIT_TEXTURE_RATIO;
    const look = LOOKS[f.key];
    make(f.key, size, size, true, (c) => drawWhole(c, f.radius, look));
    make(`${f.key}-top`, size, size, true, (c) => drawHalf(c, f.radius, look, -1));
    make(`${f.key}-bottom`, size, size, true, (c) => drawHalf(c, f.radius, look, 1));
  }
  const bomb = BOMB_RADIUS * FRUIT_TEXTURE_RATIO;
  make('bomb', bomb, bomb, true, (c) => drawBomb(c, BOMB_RADIUS));
  make('heart', 72, 72, true, (c) => drawHeart(c, 28, '#ff4d6a', '#8e1030'));
  make('heart-empty', 72, 72, true, (c) => drawHeart(c, 28, 'rgba(0,0,0,0.3)', 'rgba(255,255,255,0.35)'));
  make('splat', 320, 320, true, (c) => drawSplat(c, 150));
  make('drop', 28, 28, true, (c) => {
    c.fillStyle = '#ffffff';
    circle(c, 0, 0, 12);
    c.fill();
  });
  make('background', 1920, 1080, false, (c) => drawBackground(c, 1920, 1080));
}

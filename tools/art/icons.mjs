// 生成安卓图标和电视横幅：node tools/art/icons.mjs（先运行 render.mjs 和 backgrounds.mjs）
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(import.meta.dirname, '../..');
const res = resolve(root, 'android/app/src/main/res');
const data = (path, type) => `data:${type};base64,${readFileSync(resolve(root, 'game/assets', path)).toString('base64')}`;
const cell = (name, i, size, style) =>
  `<i style="position:absolute;width:${size}px;height:${size}px;background:url(${data(`art/${name}.webp`, 'image/webp')}) ${-i * size}px 0/${size * 3}px ${size}px;${style}"></i>`;
const slash = (w, h, style) =>
  `<svg width="${w}" height="${h}" viewBox="0 0 100 10" preserveAspectRatio="none" style="position:absolute;${style};filter:drop-shadow(0 0 ${h / 3}px #ffd23c)"><path d="M0 6 Q55 -2 100 4 Q55 5 0 6Z" fill="#fff"/></svg>`;

// 自适应图标：432 像素见方，系统只保证中间三分之二可见。
const foreground = `<body style="margin:0;width:432px;height:432px;position:relative;overflow:hidden;background:transparent">
  ${cell('watermelon', 1, 300, 'left:52px;top:28px;transform:rotate(-14deg);filter:drop-shadow(0 8px 10px #0008)')}
  ${cell('watermelon', 2, 300, 'left:80px;top:100px;transform:rotate(-14deg);filter:drop-shadow(0 8px 10px #0008)')}
  ${slash(330, 26, 'left:52px;top:212px;transform:rotate(-14deg)')}</body>`;
const background = `<body style="margin:0;width:432px;height:432px;background:radial-gradient(circle at 50% 42%,#ffc24a,#f26a1b 55%,#a82c05)"></body>`;
const chars = [['疯', '#ffd23c', -6], ['狂', '#ff8a3e', 4], ['的', '#fff3d0', -3], ['水', '#8fe04a', 5], ['果', '#ff5a5a', -5]];
const banner = `<style>@font-face{font-family:K;src:url(${data('fonts/zcool-kuaile.woff2', 'font/woff2')})}</style>
  <body style="margin:0;width:640px;height:360px;position:relative;overflow:hidden;background:url(${data('backgrounds/dojo.webp', 'image/webp')}) center/cover">
  ${cell('watermelon', 1, 250, 'left:8px;top:96px;transform:rotate(-12deg)')}${cell('watermelon', 2, 250, 'left:28px;top:158px;transform:rotate(-12deg)')}
  ${cell('grape', 0, 190, 'right:6px;top:176px')}${cell('blueberry', 0, 130, 'right:176px;top:222px')}${cell('pineapple', 0, 180, 'right:240px;top:182px;transform:rotate(-10deg)')}
  ${slash(420, 26, 'left:10px;top:248px;transform:rotate(-12deg)')}
  <div style="position:absolute;left:0;right:0;top:34px;text-align:center;font:bold 112px K;white-space:nowrap">${chars
    .map(([c, color, a]) => `<b style="display:inline-block;transform:rotate(${a}deg);color:${color};-webkit-text-stroke:16px #5a1a00;paint-order:stroke fill;font-size:${c === '的' ? 74 : 112}px">${c}</b>`)
    .join('')}</div></body>`;

const browser = await chromium.launch();
for (const [html, w, h, dir, name] of [
  [foreground, 432, 432, 'drawable-xxxhdpi', 'ic_foreground'],
  [background, 432, 432, 'drawable-xxxhdpi', 'ic_background'],
  [banner, 640, 360, 'drawable-xhdpi', 'banner'],
]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready);
  mkdirSync(resolve(res, dir), { recursive: true });
  writeFileSync(resolve(res, dir, `${name}.png`), await page.screenshot({ omitBackground: true }));
  await page.close();
}
await browser.close();

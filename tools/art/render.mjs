// 离线渲染水果贴图：node tools/art/render.mjs [--preview] [名称…]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const here = import.meta.dirname;
const KINDS = ['watermelon', 'orange', 'apple', 'peach', 'lemon', 'kiwi', 'banana', 'strawberry', 'pineapple', 'coconut', 'mango', 'pear',
  'blueberry', 'cranberry', 'grape', 'pawpaw', 'cherry', 'avocado', 'golden', 'freeze', 'storm', 'double', 'giant', 'bomb'];
const args = process.argv.slice(2);
const preview = args.includes('--preview');
const names = args.filter((a) => !a.startsWith('--'));
const out = preview ? '/tmp/art' : resolve(here, '../../game/assets/art');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
page.on('console', (m) => console.log(m.text()));
await page.setContent('<body></body>');
await page.evaluate((src) => {
  const c = document.createElement('canvas');
  const gl = c.getContext('webgl2', { premultipliedAlpha: false, preserveDrawingBuffer: true, alpha: true });
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.log('GLSL', gl.getShaderInfoLog(o)); return o; };
  const vs = sh(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(v*2.-1.,0,1);}');
  const use = (kind, part) => {
    const p = gl.createProgram();
    gl.attachShader(p, vs);
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, src.replace('//CONST', `#define uKind ${kind}\n#define uPart (${part})`)));
    gl.linkProgram(p); gl.useProgram(p);
    return gl.getUniformLocation(p, 'uRes');
  };
  window.sheet = (kind, size, parts) => {
    c.width = c.height = size;
    const s = document.createElement('canvas'); s.width = size * parts.length; s.height = size;
    const ctx = s.getContext('2d');
    gl.enable(gl.SCISSOR_TEST);
    parts.forEach((part, i) => {
      gl.viewport(0, 0, size, size); gl.uniform2f(use(kind, part), size, size);
      for (let y = 0; y < size; y += 32) { gl.scissor(0, y, size, 32); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish(); }
      ctx.drawImage(c, i * size, 0);
    });
    return s.toDataURL('image/webp', 0.9);
  };
}, readFileSync(resolve(here, 'fruits.glsl'), 'utf8'));
for (const name of names.length ? names : KINDS) {
  // 成品按 4K 画面的实际大小出图；预览用小图。
  const size = preview ? 230 : name === 'giant' ? 880 : name === 'watermelon' ? 540 : 440;
  const t = Date.now();
  const url = await page.evaluate(([k, s, p]) => window.sheet(k, s, p), [KINDS.indexOf(name), size, name === 'bomb' ? [0] : [0, -1, 1]]);
  writeFileSync(resolve(out, `${name}.webp`), Buffer.from(url.split(',')[1], 'base64'));
  console.log(name, Date.now() - t, 'ms');
}
await browser.close();

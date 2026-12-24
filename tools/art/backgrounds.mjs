// 离线渲染背景：node tools/art/backgrounds.mjs [--preview]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const here = import.meta.dirname;
const KINDS = ['dojo', 'bamboo', 'ink', 'beach', 'canyon', 'neon'];
const preview = process.argv.includes('--preview');
const names = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const out = preview ? '/tmp/art' : resolve(here, '../../game/assets/backgrounds');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
page.on('console', (m) => m.text().includes('GPU stall') || console.log(m.text()));
await page.setContent('<body></body>');
for (const name of names.length ? names : KINDS) {
  const url = await page.evaluate(([src, w, h]) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const gl = c.getContext('webgl2', { preserveDrawingBuffer: true, alpha: false });
    const p = gl.createProgram();
    const add = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.log(gl.getShaderInfoLog(o)); gl.attachShader(p, o); };
    add(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(v*2.-1.,0,1);}');
    add(gl.FRAGMENT_SHADER, src);
    gl.linkProgram(p); gl.useProgram(p);
    gl.uniform2f(gl.getUniformLocation(p, 'uRes'), w, h);
    gl.viewport(0, 0, w, h); gl.enable(gl.SCISSOR_TEST);
    for (let y = 0; y < h; y += 60) { gl.scissor(0, y, w, 60); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish(); }
    return c.toDataURL('image/webp', 0.86);
  }, [readFileSync(resolve(here, 'backgrounds.glsl'), 'utf8').replace('//CONST', `#define uKind ${KINDS.indexOf(name)}`), preview ? 800 : 1920, preview ? 450 : 1080]);
  writeFileSync(resolve(out, `${name}.webp`), Buffer.from(url.split(',')[1], 'base64'));
}
await browser.close();

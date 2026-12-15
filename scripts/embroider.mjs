// 构建时为每篇文章生成整布刺绣卡片图（1280x720 webp → public/embroidery/）。
// 编织底布铺满整卡，标题/分类图案缎面针刺绣，简介/日期/标签布面印刷，
// 金色平针边框围整卡，静态无飘动。分类决定布色/线色/图案。
// 用法：node scripts/embroider.mjs（已接入 package.json build）
// 字体：优先 scripts/fonts/ 里的粗体/常规 CJK 字体；没有则构建时从
// jsDelivr 下载 Noto Sans CJK SC 到 node_modules/.cache（不进仓库）。
// 依赖或字体不可用时只警告并跳过，首页自动回退文字卡片，不阻断构建。
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = process.cwd();
const POSTS = path.join(ROOT, 'src/content/posts');
const OUT = path.join(ROOT, 'public/embroidery');
const FONTS_DIR = path.join(ROOT, 'scripts/fonts');
const CACHE_DIR = path.join(ROOT, 'node_modules/.cache/embroidery');
const CACHE_FILE = path.join(CACHE_DIR, 'cache.json');
const SELF = fs.readFileSync(new URL(import.meta.url));
const W = 1280, H = 720, CELL = 6;

const LOOK = {
  '热点追踪': { fab: [[84, 44, 78], [38, 54, 94], [28, 76, 84], [110, 31, 47]], thr: '#f3e9d2', bor: '#d8a84a', motif: 'spark' },
  java:       { fab: [[110, 31, 47]], thr: '#f3e9d2', bor: '#d8a84a', motif: 'cup' },
  javascript: { fab: [[63, 90, 67]], thr: '#f3e9d2', bor: '#d8a84a', motif: 'braces' },
  '技术':     { fab: [[84, 66, 50]], thr: '#f3e9d2', bor: '#d8a84a', motif: 'gear' },
  '测试':     { fab: [[214, 196, 164]], thr: '#2a2420', bor: '#8a6a3a', motif: 'check' },
  _default:   { fab: [[38, 54, 94]], thr: '#f3e9d2', bor: '#d8a84a', motif: 'flower' },
};
const lookOf = cat => LOOK[cat] || LOOK[String(cat || '').toLowerCase()] || LOOK._default;

let canvasLib;
try {
  canvasLib = await import('@napi-rs/canvas');
} catch {
  console.warn('[embroider] @napi-rs/canvas 不可用，跳过刺绣卡片生成（首页回退文字卡片）。');
  process.exit(0);
}
const { createCanvas, GlobalFonts } = canvasLib;

// ---- 字体
const FONT_URLS = {
  bold: 'https://cdn.jsdelivr.net/gh/notofonts/noto-cjk@main/Sans/OTF/SimplifiedChinese/NotoSansCJKsc-Bold.otf',
  regular: 'https://cdn.jsdelivr.net/gh/notofonts/noto-cjk@main/Sans/OTF/SimplifiedChinese/NotoSansCJKsc-Regular.otf',
};
async function ensureFonts() {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const local = fs.existsSync(FONTS_DIR)
    ? fs.readdirSync(FONTS_DIR).filter(f => /\.(ttf|otf|ttc)$/i.test(f)).map(f => path.join(FONTS_DIR, f))
    : [];
  const pick = (files, kw) => files.find(f => new RegExp(kw, 'i').test(path.basename(f)));
  const found = {};
  for (const [kind, kw] of [['bold', 'bold'], ['regular', 'regular']]) {
    found[kind] = pick(local, kw) || (local.length === 1 ? local[0] : null);
    if (!found[kind]) {
      const dest = path.join(CACHE_DIR, `NotoSansCJKsc-${kind}.otf`);
      if (!fs.existsSync(dest) || fs.statSync(dest).size < 1e6) {
        const res = await fetch(FONT_URLS[kind]);
        if (!res.ok) throw new Error(`字体下载失败 ${kind}: HTTP ${res.status}`);
        fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
      }
      found[kind] = dest;
    }
  }
  GlobalFonts.registerFromPath(found.bold, 'EmbroideryBold');
  GlobalFonts.registerFromPath(found.regular, 'EmbroideryRegular');
}
try {
  await ensureFonts();
} catch (e) {
  console.warn('[embroider] 字体不可用，跳过刺绣卡片生成：', e.message);
  process.exit(0);
}
const FONT_B = s => `900 ${s}px "EmbroideryBold","Noto Sans CJK SC","PingFang SC",sans-serif`;
const FONT_R = s => `400 ${s}px "EmbroideryRegular","Noto Sans CJK SC","PingFang SC",sans-serif`;

// ---- 文章读取
function walk(d) {
  return fs.readdirSync(d, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? walk(path.join(d, e.name)) : /\.(md|mdx)$/i.test(e.name) ? [path.join(d, e.name)] : []);
}
const unquote = s => s.trim().replace(/^(["'])([\s\S]*)\1$/, '$2');
function parsePost(src) {
  const m = src.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return null;
  const fm = m[1];
  const g = k => { const r = fm.match(new RegExp('^' + k + ':\\s*(.*)$', 'm')); return r ? unquote(r[1]) : ''; };
  let tags = [];
  const inline = fm.match(/^tags:\s*\[(.*)\]\s*$/m);
  if (inline) tags = inline[1].split(',').map(t => unquote(t)).filter(Boolean);
  else {
    const block = fm.match(/^tags:\s*\n((?:\s+-\s+.*\n?)+)/m);
    if (block) tags = block[1].split('\n').map(l => unquote(l.replace(/^\s+-\s+/, ''))).filter(Boolean);
  }
  let description = g('description');
  if (!description) {
    const body = src.slice(m[0].length)
      .replace(/```[\s\S]*?```/g, ' ').replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[#>*`_~|:-]/g, ' ')
      .replace(/\s+/g, ' ').trim();
    description = body.slice(0, 120);
  }
  const date = (g('published').match(/\d{4}-\d{2}-\d{2}/) || [''])[0];
  return { title: g('title'), category: g('category'), description, tags, date, draft: g('draft') === 'true' };
}
const slugOf = f => path.relative(POSTS, f).replace(/\\/g, '/')
  .replace(/\.(md|mdx)$/i, '').replace(/\/index$/i, '').toLowerCase();
export const fileOf = slug => slug.replace(/\//g, '__') + '.webp';
const hash = s => crypto.createHash('sha1').update(s).digest();
// 每篇文章固定随机种子，构建结果可复现
function rng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// ---- 绘制
function render(card) {
  const look = lookOf(card.category);
  const fab = look.fab[hash(card.slug)[0] % look.fab.length];
  const rand = rng(hash(card.slug).readUInt32LE(0));
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const thr = hex(look.thr), bor = hex(look.bor);
  const mk = () => createCanvas(W, H);
  const cvC = mk(), cvB = mk(), cvR = mk(), cvS = mk(), cvP = mk();
  const cc = cvC.getContext('2d'), bc = cvB.getContext('2d'), rc = cvR.getContext('2d');
  const sc = cvS.getContext('2d'), pc = cvP.getContext('2d');
  for (const x of [cc, bc, rc]) x.lineCap = 'round';

  // 编织底布 + 高度图（静态柔和布面起伏明暗，非飘动）
  const imgC = cc.createImageData(W, H), imgB = bc.createImageData(W, H);
  const T = Array.from({ length: CELL }, (_, k) => Math.sin((k + .5) / CELL * Math.PI));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const over = (((x / CELL) | 0) + ((y / CELL) | 0)) & 1, v = over ? T[y % CELL] : T[x % CELL];
    const fold = 1 + .035 * Math.sin(x / W * Math.PI * 2.2 + .6) * Math.sin(y / H * Math.PI * 1.4);
    const sh = (.7 + .3 * v + (rand() - .5) * .07) * fold, i = (y * W + x) * 4;
    imgC.data[i] = fab[0] * sh; imgC.data[i + 1] = fab[1] * sh; imgC.data[i + 2] = fab[2] * sh; imgC.data[i + 3] = 255;
    imgB.data[i] = imgB.data[i + 1] = imgB.data[i + 2] = (.12 + .28 * v) * 255; imgB.data[i + 3] = 255;
  }
  cc.putImageData(imgC, 0, 0); bc.putImageData(imgB, 0, 0);
  rc.fillStyle = '#000'; rc.fillRect(0, 0, W, H);

  // 一针（同时写颜色/高度/丝线高光三层）
  const rgb = (c, f) => `rgb(${Math.min(255, c[0] * f) | 0},${Math.min(255, c[1] * f) | 0},${Math.min(255, c[2] * f) | 0})`;
  const seg = (x1, y1, x2, y2, c, w) => {
    cc.strokeStyle = rgb(c, .5); cc.lineWidth = w * 1.7;
    cc.beginPath(); cc.moveTo(x1, y1); cc.lineTo(x2, y2); cc.stroke();
    cc.strokeStyle = rgb(c, 1); cc.lineWidth = w;
    cc.beginPath(); cc.moveTo(x1, y1); cc.lineTo(x2, y2); cc.stroke();
    cc.globalAlpha = .55; cc.strokeStyle = rgb(c, 1.45); cc.lineWidth = w * .35;
    cc.beginPath(); cc.moveTo(x1 - .7, y1 - .7); cc.lineTo(x2 - .7, y2 - .7); cc.stroke(); cc.globalAlpha = 1;
    bc.strokeStyle = '#8a8a8a'; bc.lineWidth = w * 1.7;
    bc.beginPath(); bc.moveTo(x1, y1); bc.lineTo(x2, y2); bc.stroke();
    bc.strokeStyle = '#fff'; bc.lineWidth = w;
    bc.beginPath(); bc.moveTo(x1, y1); bc.lineTo(x2, y2); bc.stroke();
    rc.strokeStyle = '#fff'; rc.lineWidth = w;
    rc.beginPath(); rc.moveTo(x1, y1); rc.lineTo(x2, y2); rc.stroke();
  };

  // 形状层：分类图案 + 标题（之后统一缎面针填充）
  const cx = 196, cy = 216, r = 80;
  const ell = (x, y, rx, ry, ang, col) => { sc.fillStyle = col; sc.beginPath(); sc.ellipse(x, y, rx, ry, ang, 0, 7); sc.fill(); };
  const MOTIF = {
    flower() { ell(cx - .35 * r, cy + .8 * r, .5 * r, .18 * r, -.9, '#4f8f7a'); ell(cx + .4 * r, cy + .75 * r, .5 * r, .18 * r, .9, '#3f7a68');
      for (let k = 0; k < 8; k++) { const t = k / 8 * 6.283; ell(cx + Math.cos(t) * .55 * r, cy + Math.sin(t) * .55 * r, .38 * r, .18 * r, t, k % 2 ? '#e27d86' : '#c8434f'); }
      ell(cx, cy, .3 * r, .3 * r, 0, '#d8a84a'); },
    spark() { sc.fillStyle = '#d8a84a'; sc.beginPath(); for (let k = 0; k < 8; k++) { const t = k / 8 * 6.283 - 1.5708, d = k % 2 ? .3 * r : r; sc.lineTo(cx + Math.cos(t) * d, cy + Math.sin(t) * d); } sc.closePath(); sc.fill();
      sc.fillStyle = '#c8434f'; sc.beginPath(); sc.arc(cx, cy, .22 * r, 0, 7); sc.fill(); },
    cup() { sc.fillStyle = '#f3e9d2'; sc.beginPath(); sc.roundRect(cx - .6 * r, cy - .1 * r, 1.05 * r, .9 * r, .15 * r); sc.fill();
      sc.strokeStyle = '#f3e9d2'; sc.lineWidth = .15 * r; sc.beginPath(); sc.arc(cx + .5 * r, cy + .35 * r, .28 * r, -1.2, 1.2); sc.stroke();
      sc.strokeStyle = '#d8a84a'; sc.lineWidth = .12 * r; for (const dx of [-.3, .1]) { sc.beginPath(); sc.moveTo(cx + dx * r, cy - .2 * r); sc.quadraticCurveTo(cx + (dx + .18) * r, cy - .5 * r, cx + dx * r, cy - .85 * r); sc.stroke(); } },
    braces() { sc.fillStyle = '#d8a84a'; sc.font = FONT_B(r * 1.7); sc.textAlign = 'center'; sc.textBaseline = 'middle'; sc.fillText('{ }', cx, cy + 4); },
    gear() { sc.fillStyle = '#d8a84a'; sc.beginPath(); for (let k = 0; k < 8; k++) { sc.save(); sc.translate(cx, cy); sc.rotate(k / 8 * 6.283); sc.rect(-.16 * r, -r, .32 * r, 2 * r); sc.restore(); }
      sc.arc(cx, cy, .72 * r, 0, 7); sc.fill(); sc.globalCompositeOperation = 'destination-out'; sc.beginPath(); sc.arc(cx, cy, .3 * r, 0, 7); sc.fill(); sc.globalCompositeOperation = 'source-over'; },
    check() { sc.fillStyle = '#4f8f7a'; sc.beginPath(); sc.arc(cx, cy, r, 0, 7); sc.fill();
      sc.strokeStyle = '#f3e9d2'; sc.lineWidth = .17 * r; sc.lineCap = 'round'; sc.lineJoin = 'round'; sc.beginPath(); sc.moveTo(cx - .45 * r, cy + .02 * r); sc.lineTo(cx - .1 * r, cy + .38 * r); sc.lineTo(cx + .5 * r, cy - .35 * r); sc.stroke(); },
  };
  MOTIF[look.motif]();

  const toks = t => t.match(/[A-Za-z0-9_.\-/+#·]+\s*|[\s\S]/g) || [];
  const wrap = (ctx, t, maxW) => {
    const out = []; let cur = '';
    for (const k of toks(t)) {
      if (cur && ctx.measureText(cur + k).width > maxW && !'、，。；：！？）」』'.includes(k.trim())) { out.push(cur.trimEnd()); cur = k.trimStart(); }
      else cur += k;
    }
    if (cur) out.push(cur.trimEnd());
    for (let i = 0; i < out.length - 1; i++)
      if (out[i].endsWith('·')) { out[i] = out[i].slice(0, -1).trimEnd(); out[i + 1] = '· ' + out[i + 1]; }
    return out;
  };
  let size = 44, lines = [];
  for (let s = 76; s >= 44; s -= 4) { sc.font = FONT_B(s); const ls = wrap(sc, card.title, 852); if (ls.length <= 2 && ls.length * s * 1.25 <= 200) { size = s; lines = ls; break; } }
  if (!lines.length) { sc.font = FONT_B(44); lines = wrap(sc, card.title, 852).slice(0, 2); }
  sc.font = FONT_B(size); sc.fillStyle = look.thr; sc.textAlign = 'left'; sc.textBaseline = 'middle';
  lines.forEach((l, i) => sc.fillText(l, 330, cy + (i - (lines.length - 1) / 2) * size * 1.25));

  // 缎面针填充：斜向扫描形状层
  const data = sc.getImageData(0, 0, W, H).data, ang = .95;
  const d = [Math.cos(ang), Math.sin(ang)], n = [-d[1], d[0]], R = Math.hypot(W, H) / 2, SP = 3.7;
  const emit = (x1, y1, x2, y2) => {
    const mx = ((x1 + x2) / 2) | 0, my = ((y1 + y2) / 2) | 0;
    if (mx < 0 || my < 0 || mx >= W || my >= H) return;
    const i = (my * W + mx) * 4;
    if (data[i + 3] < 100) return;
    const f = .9 + rand() * .2;
    seg(x1, y1, x2, y2, [data[i] * f, data[i + 1] * f, data[i + 2] * f], 3.2);
  };
  for (let s = -R; s < R; s += SP) {
    let run = null, lx = 0, ly = 0, tg = 0;
    for (let t = -R; t < R; t += 1.8) {
      const x = W / 2 + n[0] * s + d[0] * t, y = H / 2 + n[1] * s + d[1] * t;
      const ins = x >= 0 && y >= 0 && x < W && y < H && data[(((y | 0) * W) + (x | 0)) * 4 + 3] > 110;
      if (ins) { lx = x; ly = y; if (!run) { run = [x, y, t]; tg = 6 + rand() * 12; } else if (t - run[2] >= tg) { emit(run[0], run[1], x, y); run = [x, y, t]; tg = 13 + rand() * 4; } }
      else if (run) { if (t - run[2] > 3) emit(run[0], run[1], lx, ly); run = null; }
    }
  }

  // 印刷层：分类 / 日期 / 简介 / 标签（布面印刷感，轻微压印暗影）
  const MX = 88;
  const cream = `rgba(${thr[0]},${thr[1]},${thr[2]},0.94)`;
  const creamDim = `rgba(${thr[0]},${thr[1]},${thr[2]},0.82)`;
  pc.textBaseline = 'middle';
  pc.font = FONT_B(30); pc.fillStyle = look.motif === 'check' ? '#8a6a3a' : '#e8c87a'; pc.textAlign = 'left';
  pc.fillText(card.category || '随记', MX, 84);
  pc.font = FONT_R(29); pc.fillStyle = creamDim; pc.textAlign = 'right';
  if (card.date) pc.fillText(card.date, W - MX, 84);
  pc.font = FONT_R(37); pc.fillStyle = cream; pc.textAlign = 'left';
  wrap(pc, card.description, W - 2 * MX).slice(0, 3)
    .forEach((l, i) => pc.fillText(l, MX, 404 + i * 60));
  pc.font = FONT_R(28);
  const tagBoxes = []; let tx = MX;
  for (const tag of card.tags.slice(0, 5)) {
    const tw = pc.measureText(tag).width + 52;
    if (tx + tw > W - MX) break;
    tagBoxes.push([tx, 604, tx + tw, 656]);
    pc.fillStyle = cream; pc.textAlign = 'center';
    pc.fillText(tag, tx + tw / 2, 632);
    tx += tw + 22;
  }
  cc.drawImage(cvP, 0, 0);

  // 平针：标题下分隔线、标签胶囊虚线、金色边框围整卡
  const runSt = (x1, y1, x2, y2, w = 3.4, dash = 24, gap = 16) => {
    const L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L;
    for (let t = 0; t < L - dash; t += dash + gap)
      seg(x1 + ux * t, y1 + uy * t, x1 + ux * (t + dash), y1 + uy * (t + dash), bor, w);
  };
  runSt(MX, 336, W - MX, 336, 3.0, 20, 14);
  for (const [x1, y1, x2, y2] of tagBoxes) {
    const rr = (y2 - y1) / 2;
    runSt(x1 + rr, y1, x2 - rr, y1, 2.6, 13, 9);
    runSt(x2 - rr, y2, x1 + rr, y2, 2.6, 13, 9);
    for (const [ccx, a0] of [[x2 - rr, -90], [x1 + rr, 90]]) {
      const steps = 14;
      for (let k = 0; k < steps; k += 2) {
        const a1 = (a0 + 180 * k / steps) * Math.PI / 180, a2 = (a0 + 180 * (k + 1) / steps) * Math.PI / 180;
        seg(ccx + rr * Math.cos(a1), 630 + rr * Math.sin(a1), ccx + rr * Math.cos(a2), 630 + rr * Math.sin(a2), bor, 2.6);
      }
    }
  }
  const m = 24;
  runSt(m, m, W - m, m, 3.8, 26, 16); runSt(W - m, m, W - m, H - m, 3.8, 26, 16);
  runSt(W - m, H - m, m, H - m, 3.8, 26, 16); runSt(m, H - m, m, m, 3.8, 26, 16);

  // 烘焙光照：高度图法线 → 漫反射 + 丝线高光
  const C = cc.getImageData(0, 0, W, H), B = bc.getImageData(0, 0, W, H).data, S = rc.getImageData(0, 0, W, H).data;
  const L = [-.451, -.551, .702], Hv = [-.2445, -.2986, .9225];
  const hgt = (x, y) => B[((y * W) + x) * 4];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const gx = (hgt(x + 1, y) - hgt(x - 1, y)) / 255 * 3, gy = (hgt(x, y + 1) - hgt(x, y - 1)) / 255 * 3;
    const il = 1 / Math.hypot(gx, gy, 1), nx = -gx * il, ny = -gy * il, nz = il;
    const df = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
    const sh = .35 + .65 * df / .702;
    const sp = Math.pow(Math.max(0, nx * Hv[0] + ny * Hv[1] + nz * Hv[2]), 28) * S[((y * W) + x) * 4] / 255 * 150;
    const i = (y * W + x) * 4;
    C.data[i] = Math.min(255, C.data[i] * sh + sp);
    C.data[i + 1] = Math.min(255, C.data[i + 1] * sh + sp);
    C.data[i + 2] = Math.min(255, C.data[i + 2] * sh + sp);
  }
  cc.putImageData(C, 0, 0);
  return cvC;
}

// ---- 主流程（缓存：内容/脚本没变就跳过）
if (!fs.existsSync(POSTS)) { console.warn('[embroider] 找不到文章目录，跳过。'); process.exit(0); }
fs.mkdirSync(OUT, { recursive: true });
let cache = {}; try { cache = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')); } catch {}
let made = 0, skipped = 0;
const t0 = Date.now();
for (const f of walk(POSTS)) {
  const post = parsePost(fs.readFileSync(f, 'utf8'));
  if (!post || !post.title || post.draft) continue;
  const slug = slugOf(f), out = path.join(OUT, fileOf(slug));
  const key = hash(JSON.stringify([post, slug]) + SELF).toString('hex');
  if (cache[slug] === key && fs.existsSync(out)) { skipped++; continue; }
  fs.writeFileSync(out, render({ ...post, slug }).encodeSync('webp', 72));
  cache[slug] = key; made++;
}
fs.writeFileSync(CACHE_FILE, JSON.stringify(cache));
console.log(`[embroider] 新生成 ${made} 张，跳过 ${skipped} 张（${((Date.now() - t0) / 1000).toFixed(1)}s）→ public/embroidery/`);

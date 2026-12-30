// golove.github.io 纯静态生成脚本（零依赖，不用 Astro）
// 文章来源：posts/*.md（本地手写）+ src/content/posts/*.md（GitHub Trending 自动流水线）
// 输出：dist/  -> GitHub Pages
import { readdir, readFile, writeFile, mkdir, cp, rm, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(ROOT, "dist");
const SITE = "https://golove.github.io";
const POST_DIRS = ["posts", "src/content/posts"];

const esc = (s = "") => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function parseFrontmatter(raw) {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { meta: {}, body: raw };
  const meta = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([\w-]+):\s*(.*)$/);
    if (!kv) continue;
    let v = kv[2].trim();
    if (v.startsWith("[") && v.endsWith("]")) {
      try { v = JSON.parse(v.replace(/'/g, '"')); } catch { v = v.slice(1, -1).split(",").map((x) => x.trim().replace(/^["']|["']$/g, "")).filter(Boolean); }
    } else if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      try { v = JSON.parse(v); } catch { v = v.slice(1, -1); }
    } else if (v === "true") v = true;
    else if (v === "false") v = false;
    meta[kv[1]] = v;
  }
  return { meta, body: raw.slice(m[0].length) };
}

function inline(s) {
  const codes = [];
  s = s.replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
  s = esc(s);
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, '<img alt="$1" src="$2" loading="lazy">');
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, '<a href="$2">$1</a>');
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
  s = s.replace(/~~([^~]+)~~/g, "<del>$1</del>");
  s = s.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2">$2</a>');
  s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${esc(codes[+i])}</code>`);
  return s;
}

function mdToHtml(md) {
  const lines = md.split(/\r?\n/);
  const out = [];
  let i = 0, para = [], list = null;
  const flushPara = () => { if (para.length) { out.push(`<p>${inline(para.join(" "))}</p>`); para = []; } };
  const flushList = () => { if (list) { out.push(`</${list}>`); list = null; } };
  while (i < lines.length) {
    const line = lines[i];
    const fence = line.match(/^```(\w*)/);
    if (fence) {
      flushPara(); flushList();
      const buf = []; i++;
      while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
      i++;
      out.push(`<pre><code>${esc(buf.join("\n"))}</code></pre>`);
      continue;
    }
    if (/^\s*\|.*\|\s*$/.test(line) && i + 1 < lines.length && /^\s*\|?[\s:|-]+\|?\s*$/.test(lines[i + 1])) {
      flushPara(); flushList();
      const cells = (l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      const head = cells(line); i += 2;
      let t = "<table><thead><tr>" + head.map((c) => `<th>${inline(c)}</th>`).join("") + "</tr></thead><tbody>";
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) {
        t += "<tr>" + cells(lines[i]).map((c) => `<td>${inline(c)}</td>`).join("") + "</tr>"; i++;
      }
      out.push(t + "</tbody></table>");
      continue;
    }
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) { flushPara(); flushList(); out.push(`<h${h[1].length}>${inline(h[2].trim())}</h${h[1].length}>`); i++; continue; }
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { flushPara(); flushList(); out.push("<hr>"); i++; continue; }
    if (/^\s*>\s?/.test(line)) {
      flushPara(); flushList();
      const buf = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^\s*>\s?/, ""));
      out.push(`<blockquote>${mdToHtml(buf.join("\n"))}</blockquote>`);
      continue;
    }
    const ul = line.match(/^\s*[-*+]\s+(.*)$/);
    const ol = line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (ul || ol) {
      flushPara();
      const kind = ul ? "ul" : "ol";
      if (list !== kind) { flushList(); out.push(`<${kind}>`); list = kind; }
      out.push(`<li>${inline((ul || ol)[1])}</li>`); i++; continue;
    }
    if (!line.trim()) { flushPara(); flushList(); i++; continue; }
    if (/^\s*</.test(line)) { flushPara(); flushList(); out.push(line); i++; continue; }
    para.push(line.trim()); i++;
  }
  flushPara(); flushList();
  return out.join("\n");
}

async function loadPosts() {
  const bySlug = new Map();
  for (const dir of POST_DIRS) {
    const abs = path.join(ROOT, dir);
    if (!existsSync(abs)) continue;
    for (const name of await readdir(abs)) {
      if (!name.endsWith(".md") || name === "README.md") continue;
      const slug = name.replace(/\.md$/, "");
      if (bySlug.has(slug)) continue;
      const raw = await readFile(path.join(abs, name), "utf8");
      const { meta, body } = parseFrontmatter(raw);
      if (meta.draft === true) continue;
      const date = String(meta.published || meta.date || "").slice(0, 10);
      bySlug.set(slug, {
        slug,
        title: meta.title || slug,
        date,
        description: meta.description || "",
        tags: Array.isArray(meta.tags) ? meta.tags : [],
        category: meta.category || "随笔",
        image: meta.image || (body.match(/!\[[^\]]*\]\((https?:[^)\s]+)/)?.[1] || body.match(/<img[^>]+src=["'](https?:[^"']+)["']/)?.[1] || ""),
        html: mdToHtml(body.replace(/^#\s+.*\n/, "")),
      });
    }
  }
  return [...bySlug.values()].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
}

const nav = `<nav><div class="logo">✦ <a href="/" style="text-decoration:none;color:inherit"><b>golove</b> 的绣布杂志</a></div>
<div class="links"><a href="/">首页</a><a href="/archive/">归档</a><a href="/about/">关于</a><a href="/rss.xml">RSS</a></div>
<div class="switch" role="group" aria-label="背景模式">
<button type="button" data-set="petal" aria-pressed="true">🌸 花瓣</button>
<button type="button" data-set="star" aria-pressed="false">✨ 星空</button>
<button type="button" data-set="snow" aria-pressed="false">❄️ 雪花</button>
</div></nav>`;

function page(title, desc, body) {
  return `<!doctype html><html lang="zh-CN" data-mode="petal"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · golove</title><meta name="description" content="${esc(desc)}">
<link rel="stylesheet" href="/assets/style.css?v=20261230-cfwheel"><link rel="alternate" type="application/rss+xml" href="/rss.xml">
</head><body>
<canvas id="fg" aria-hidden="true"></canvas><canvas id="bg" aria-hidden="true"></canvas><canvas id="bg-front" aria-hidden="true"></canvas>
<div class="wrap">${nav}
${body}
<footer>✿ 自在飞花轻似梦，无边丝雨细如愁 ✿</footer></div>
<script src="/assets/coverflow.js?v=20261230-cfwheel"></script><script src="/assets/masonry.js?v=20261230-cfwheel"></script><script src="/assets/bg.js?v=20261230-cfwheel"></script></body></html>`;
}

const card = (p, big = false) => `<article class="card${big ? "" : " mini"}">
${p.image ? `<div class="thumb img"><img src="${esc(p.image)}" alt="${esc(p.title)}" loading="lazy" onerror="this.parentNode.remove()"></div>` : big ? `<div class="thumb">${esc(p.category)}</div>` : ""}
<span class="tag">${esc(p.category)}</span>
<${big ? "h2" : "h3"}><a href="/posts/${p.slug}/">${esc(p.title)}</a></${big ? "h2" : "h3"}>
${p.description ? `<p>${esc(p.description)}</p>` : ""}
<div class="meta">${esc(p.date)}${p.tags.length ? " · " + p.tags.map(esc).join(" / ") : ""}</div></article>`;

// Coverflow 精选行：取最新 15 篇（带图优先排前），头条下方一行立体轮播
const coverCard = (p) => `<article class="cf-card"><a href="/posts/${p.slug}/" draggable="false">
<div class="cf-img">${p.image ? `<img src="${esc(p.image)}" alt="${esc(p.title)}" width="496" height="670" loading="lazy" decoding="async" draggable="false" onerror="this.remove()">` : ""}</div>
<div class="cf-dim"></div><div class="cf-shade"><span class="tag">${esc(p.category)}</span>
<h3>${esc(p.title)}</h3><div class="meta">${esc(p.date)}</div></div></a></article>`;
const coverflow = (ps) => ps.length < 3 ? "" : `
<section class="coverflow" aria-label="精选文章">
<div class="cf-head"><h2>✦ 精选</h2><span>拖动 / 滚轮 / 点击切换</span></div>
<div class="cf-stage" tabindex="0">${ps.map(coverCard).join("")}
<button type="button" class="cf-nav cf-prev" aria-label="上一张">‹</button>
<button type="button" class="cf-nav cf-next" aria-label="下一张">›</button></div>
<div class="cf-dots"></div></section>`;

async function write(rel, content) {
  const abs = path.join(DIST, rel);
  await mkdir(path.dirname(abs), { recursive: true });
  await writeFile(abs, content);
}

const posts = await loadPosts();
await rm(DIST, { recursive: true, force: true });
await mkdir(DIST, { recursive: true });
await cp(path.join(ROOT, "assets"), path.join(DIST, "assets"), { recursive: true });
if (existsSync(path.join(ROOT, "public"))) {
  await cp(path.join(ROOT, "public"), DIST, { recursive: true, force: false }).catch(() => {});
}

// 首页：头条大卡 + 横向优先瀑布流（masonry.js 按最短列从左到右填满，不留空块）
const [head, ...rest] = posts;
await write("index.html", page("golove 的绣布杂志", "自动收集 GitHub Trending，也记录自己做的软件和生活。", `
<section class="hero"><small id="hero-kicker">PETAL · PLUM BEHIND GLASS · EMBROIDERED</small>
<h1 id="hero-title">花瓣落下，红梅在侧</h1>
<p id="hero-desc">自动收集 GitHub Trending，也记录自己做的软件和生活。</p>
<span class="hint" id="hero-hint">右上角可切换 花瓣 / 星空 / 雪花</span></section>
${head ? `<div class="headline">${card(head, true)}</div>` : ""}
${coverflow([...posts].sort((a,b)=>(b.image?1:0)-(a.image?1:0)).slice(0,15))}
<div class="masonry">${rest.map((p) => card(p)).join("")}</div>`));

// 文章页
for (const p of posts) {
  await write(`posts/${p.slug}/index.html`, page(p.title, p.description, `
<article class="article"><span class="tag">${esc(p.category)}</span>
<h1>${esc(p.title)}</h1><div class="meta">${esc(p.date)}${p.tags.length ? " · " + p.tags.map((t) => `<a href="/tags/${encodeURIComponent(t)}/">${esc(t)}</a>`).join(" / ") : ""}</div>
${p.html}</article>`));
}

// 归档 / 标签 / 分类 / 关于 / 404
await write("archive/index.html", page("归档", "全部文章", `<section class="hero"><h1>归档</h1><p>共 ${posts.length} 篇</p></section><div class="masonry">${posts.map((p) => card(p)).join("")}</div>`));
const byTag = new Map(), byCat = new Map();
for (const p of posts) {
  for (const t of p.tags) byTag.set(t, [...(byTag.get(t) || []), p]);
  byCat.set(p.category, [...(byCat.get(p.category) || []), p]);
}
for (const [t, ps] of byTag) await write(`tags/${t}/index.html`, page(`标签 ${t}`, t, `<section class="hero"><h1># ${esc(t)}</h1></section><div class="masonry">${ps.map((p) => card(p)).join("")}</div>`));
for (const [c, ps] of byCat) await write(`category/${c}/index.html`, page(`分类 ${c}`, c, `<section class="hero"><h1>${esc(c)}</h1></section><div class="masonry">${ps.map((p) => card(p)).join("")}</div>`));

let about = "自在飞花轻似梦，无边丝雨细如愁。";
const aboutPath = path.join(ROOT, "src/content/spec/about.md");
if (existsSync(aboutPath)) about = mdToHtml(parseFrontmatter(await readFile(aboutPath, "utf8")).body);
await write("about/index.html", page("关于", "关于 golove", `<article class="article"><h1>关于</h1>${about.startsWith("<") ? about : `<p>${esc(about)}</p>`}</article>`));
await write("404.html", page("404", "页面不存在", `<section class="hero"><h1>404</h1><p>这片花瓣飘走了。<a href="/">回首页</a></p></section>`));

// RSS + sitemap
const rssItems = posts.slice(0, 30).map((p) => `<item><title>${esc(p.title)}</title><link>${SITE}/posts/${p.slug}/</link><guid>${SITE}/posts/${p.slug}/</guid><pubDate>${p.date ? new Date(p.date + "T00:00:00+08:00").toUTCString() : ""}</pubDate><description>${esc(p.description)}</description></item>`).join("");
await write("rss.xml", `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>golove</title><link>${SITE}</link><description>golove 的绣布杂志</description>${rssItems}</channel></rss>`);
await write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${["/", "/archive/", "/about/", ...posts.map((p) => `/posts/${p.slug}/`)].map((u) => `<url><loc>${SITE}${u}</loc></url>`).join("")}</urlset>`);

console.log(`Built ${posts.length} posts -> dist/`);

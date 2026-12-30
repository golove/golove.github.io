// Coverflow 精选行 v2（纯 JS 3D，参数对照 Motion Gallery coverflow + 用户参考图实测）
//
// 研究结论（2026-12-30）：
// - Motion Gallery coverflow 默认：竖卡 240×320、turn 55°、spread 0.3（侧卡间距/卡宽）、
//   depth 0.5（侧卡后退/卡宽）、centerSpacing 0.8（中心到邻卡/卡宽）。
// - 用户参考图实测（中心卡宽记为 W）：邻卡投影宽 ≈0.65W（→ rotateY≈48°），
//   远卡可见条 ≈0.28W（侧步 ≈0.3W，被前卡遮住只露一条），远卡 rotateY≈70°，
//   中心到邻卡 ≈0.8W，一行挤满 13–15 张、边缘出血、不淡出。
// - 旧版不理想的原因：横卡 360×320、只 9 张、中心距 0.92W、远卡透明度淡出，
//   所以只看得到约 5 张、稀疏不挤压。
//
// 本版：竖卡、15 张、turn 随距离饱和（邻卡 48°→远卡 ~70°）、
// centerSpacing 0.82W、spread 0.30W、depth 首步 0.45W 后缓增、
// 弹簧物理（带速度与拖动惯性）代替帧率相关的指数缓动。
(() => {
  const root = document.querySelector(".coverflow");
  if (!root) return;
  const stage = root.querySelector(".cf-stage");
  const cards = [...root.querySelectorAll(".cf-card")];
  const dotsBox = root.querySelector(".cf-dots");
  if (!stage || cards.length < 2) return;

  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const N = cards.length;
  let pos = Math.floor(N / 2);   // 连续位置（小数=拖动/弹簧途中），从正中间开始，两侧对称挤满
  let target = pos;
  let vel = 0;                   // 弹簧速度（张/秒）
  let raf = null, lastT = 0;

  const dots = cards.map((_, i) => {
    const d = document.createElement("button");
    d.type = "button";
    d.className = "cf-dot";
    d.setAttribute("aria-label", `第 ${i + 1} 张`);
    d.addEventListener("click", () => go(i));
    dotsBox.appendChild(d);
    return d;
  });

  // 卡宽缓存：render 每帧读 offsetWidth 会强制同步布局，是滑动卡顿主因之一
  let W = cards[0].offsetWidth || 240;
  const cardW = () => W;
  const dims = cards.map(c => c.querySelector(".cf-dim"));
  let lastCenter = -1, lastPos = NaN;
  const shadeQ = new Array(N).fill(-1), dimQ = new Array(N).fill(-1), visQ = new Array(N).fill(true);
  const CENTER = 0.82;  // centerSpacing（×卡宽），Motion 默认 0.8
  const SPREAD = 0.33;  // spread（×卡宽），Motion 默认 0.3，参考图侧条 ≈0.28W
  const DEPTH = 0.50;   // 首步后退（×卡宽），Motion 默认 0.5，略减以免邻卡缩太小
  const TURN = 72;      // 远卡 rotateY 上限，参考图 ≈70°

  function render() {
    if (Math.abs(pos - lastPos) < 0.0004) return; // 位置没动就不写 DOM
    lastPos = pos;
    const centerIdx = Math.round(pos);
    for (let i = 0; i < N; i++) {
      const off = i - pos, abs = Math.abs(off), sign = Math.sign(off);
      const vis = abs <= 8.2;
      if (vis !== visQ[i]) { visQ[i] = vis; cards[i].style.visibility = vis ? "" : "hidden"; }
      if (!vis) continue;
      const x = sign * W * (abs <= 1 ? abs * CENTER : CENTER + (abs - 1) * SPREAD);
      const z = -W * (Math.min(abs, 1) * DEPTH + Math.max(abs - 1, 0) * 0.07);
      const ry = -sign * TURN * abs / (abs + 0.5);
      // 只写 transform（合成器属性）；不再写 filter:brightness（每帧整卡重绘大图）
      cards[i].style.transform =
        `translate(-50%,-50%) translate3d(${x.toFixed(1)}px,0,${z.toFixed(1)}px) rotateY(${ry.toFixed(2)}deg)`;
      // 压暗改黑色遮罩 opacity（合成器），且量化到 0.02 才写，避免无谓样式失效
      const dim = Math.round(Math.min(abs, 4) * 0.045 / 0.02) * 0.02;
      if (dim !== dimQ[i]) { dimQ[i] = dim; if (dims[i]) dims[i].style.opacity = dim.toFixed(2); }
      const shade = Math.round(Math.max(0, 1 - abs * 1.15) / 0.02) * 0.02;
      if (shade !== shadeQ[i]) { shadeQ[i] = shade; cards[i].style.setProperty("--cf-shade", shade.toFixed(2)); }
    }
    if (centerIdx !== lastCenter) {
      // zIndex / is-center / 圆点只在中心卡变化时写，不每帧 toggle 15 张
      cards.forEach((card, i) => {
        card.style.zIndex = String(100 - Math.round(Math.abs(i - centerIdx) * 10));
        card.classList.toggle("is-center", centerIdx === i);
      });
      dots.forEach((d, i) => d.classList.toggle("on", i === centerIdx));
      lastCenter = centerIdx;
    }
  }
  // 滑动期间给 <html> 打标：CSS 降导航毛玻璃，bg.js 把花瓣降到隔帧绘制
  let moving = false;
  function setMoving(on) {
    if (on === moving) return; moving = on;
    document.documentElement.classList.toggle("cf-moving", on);
  }

  // 弹簧积分：stiffness 170 / damping 27（ζ≈1.03，微过阻尼不回弹过头），与帧率无关
  function animate(t) {
    const dt = Math.min(0.032, Math.max(0.001, (t - lastT) / 1000 || 0.016));
    lastT = t;
    const accel = (target - pos) * 170 - vel * 27;
    vel += accel * dt;
    pos += vel * dt;
    if (Math.abs(target - pos) < 0.0008 && Math.abs(vel) < 0.004) {
      pos = target; vel = 0; render(); raf = null; setMoving(false); return;
    }
    render();
    raf = requestAnimationFrame(animate);
  }
  function kick() {
    if (reduced) { pos = target; vel = 0; render(); return; }
    setMoving(true);
    if (!raf) { lastT = performance.now(); raf = requestAnimationFrame(animate); }
  }
  function go(i) {
    target = Math.max(0, Math.min(N - 1, i));
    kick();
  }

  root.querySelector(".cf-prev")?.addEventListener("click", () => go(Math.round(target) - 1));
  root.querySelector(".cf-next")?.addEventListener("click", () => go(Math.round(target) + 1));
  root.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") { e.preventDefault(); go(Math.round(target) - 1); }
    if (e.key === "ArrowRight") { e.preventDefault(); go(Math.round(target) + 1); }
    if (e.key === "Home") { e.preventDefault(); go(0); }
    if (e.key === "End") { e.preventDefault(); go(N - 1); }
  });

  // 拖动：1:1 跟手（位移按 centerSpacing 换算成张数），松手带惯性甩到目标张
  let dragging = false, startX = 0, startPos = 0, moved = 0, dragRaf = null;
  let lastX = 0, lastMoveT = 0, dragVel = 0; // 张/秒
  let dragPointerId = null, captured = false, suppressClickUntil = 0;
  stage.addEventListener("pointerdown", (e) => {
    // 左右按钮在 stage 里面：若在这里 setPointerCapture，click 会被重定向到 stage，
    // 按钮永远收不到 click（圆点在 stage 外所以一直正常）。按钮按下直接放行。
    if (e.target.closest(".cf-nav")) return;
    dragging = true; moved = 0; startX = lastX = e.clientX; startPos = pos;
    dragVel = 0; lastMoveT = performance.now();
    dragPointerId = e.pointerId; captured = false;
    if (raf) { cancelAnimationFrame(raf); raf = null; }
    vel = 0;
    // 不在 pointerdown 就 setPointerCapture：捕获会把随后的 click 重定向到 stage，
    // 卡片链接永远收不到点击（中间卡进不了文章、侧卡也转不过来）。
    // 等位移超过点击阈值、确认是拖动后再捕获，单击的 click 就能正常落到卡片上。
  });
  stage.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const dx = e.clientX - startX;
    moved = Math.max(moved, Math.abs(dx));
    if (!captured && moved > 8) {
      // 确认是拖动才捕获指针（之后 click 落到 stage，不会误触发卡片链接）
      captured = true;
      try { stage.setPointerCapture(dragPointerId); } catch { /* 已释放则忽略 */ }
      stage.classList.add("dragging"); setMoving(true);
    }
    const now = performance.now();
    const dt = (now - lastMoveT) / 1000;
    if (dt > 0.004) {
      const instVel = -(e.clientX - lastX) / (cardW() * CENTER) / dt;
      dragVel = dragVel * 0.65 + instVel * 0.35;
      lastX = e.clientX; lastMoveT = now;
    }
    // 边缘橡皮筋：超出首尾时阻力渐增
    let next = startPos - dx / (cardW() * CENTER);
    if (next < 0) next = next * 0.35;
    if (next > N - 1) next = N - 1 + (next - (N - 1)) * 0.35;
    pos = target = next;
    // pointermove 可能比刷新率密，合并到下一帧再渲染
    if (!dragRaf) dragRaf = requestAnimationFrame(() => { dragRaf = null; render(); });
  });
  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    stage.classList.remove("dragging");
    if (moved > 8) suppressClickUntil = performance.now() + 350; // 拖动松手不算点击
    setTimeout(() => { moved = 0; }, 0); // click 事件之后清掉，免得键盘回车被旧拖动误伤
    // 惯性投影 0.22 秒再取整；速度交给弹簧，松手不顿挫
    vel = Math.max(-6, Math.min(6, dragVel));
    go(Math.round(pos + vel * 0.22));
  };
  // pointerup 挂 window：未捕获的单击若在 stage 外松手，stage 收不到 pointerup，
  // dragging 会残留；捕获后的拖动事件也会冒泡到 window，两种情况都覆盖。
  addEventListener("pointerup", endDrag);
  addEventListener("pointercancel", endDrag);
  // 拖动后紧随的 click 在捕获阶段吞掉，免得误点卡片/按钮（双保险）
  stage.addEventListener("click", (e) => {
    if (performance.now() < suppressClickUntil) { e.preventDefault(); e.stopPropagation(); }
  }, true);

  // 点击：侧卡先转到中间，中间卡才进文章；拖动后不触发
  cards.forEach((card, i) => {
    card.addEventListener("click", (e) => {
      if (moved > 8 || Math.round(pos) !== i) { e.preventDefault(); if (moved <= 8) go(i); }
    });
  });

  // 滚轮/触控板横滑：连续目标而非一格一跳。
  // 旧逻辑「累积满 42px 切一张 + 240ms 锁定且锁定期间事件全丢」在触控板上
  // 把一次横滑切成断续的单步、惯性全被吞掉，所以卡；点圆点是单次弹簧所以流畅。
  // 现在：每个 wheel 事件只把 delta 折算成小数张数累加到 target（O(1)，不渲染），
  // 弹簧在 rAF 里平滑跟随移动中的目标；停手 140ms 后吸附到最近一张。
  let wheelSnapT = 0;
  stage.addEventListener("wheel", (e) => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return; // 纵向滚动不劫持
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1; // 行/页 → px
    // 位移按中心距折算成张数，1:1 跟手；触控板惯性尾巴自然延续，不丢事件
    target = Math.max(0, Math.min(N - 1, target + (e.deltaX * unit) / (cardW() * CENTER)));
    kick();
    clearTimeout(wheelSnapT);
    wheelSnapT = setTimeout(() => go(Math.round(target)), 140);
  }, { passive: false });

  let resizeT = 0;
  addEventListener("resize", () => {
    clearTimeout(resizeT);
    resizeT = setTimeout(() => { W = cards[0].offsetWidth || W; lastPos = NaN; render(); }, 80);
  });
  render();
  // 空闲时逐张预解码封面图，避免滑动到未解码大图时主线程解码卡顿
  const imgs = cards.map(c => c.querySelector("img")).filter(Boolean);
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 200));
  idle(() => { let i = 0; const step = () => { if (i < imgs.length) { imgs[i++].decode?.().catch(() => {}); setTimeout(step, 60); } }; step(); });
})();

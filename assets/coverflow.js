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

  const cardW = () => cards[0].offsetWidth || 240;
  const CENTER = 0.82;  // centerSpacing（×卡宽），Motion 默认 0.8
  const SPREAD = 0.33;  // spread（×卡宽），Motion 默认 0.3，参考图侧条 ≈0.28W
  const DEPTH = 0.50;   // 首步后退（×卡宽），Motion 默认 0.5，略减以免邻卡缩太小
  const TURN = 72;      // 远卡 rotateY 上限，参考图 ≈70°

  function render() {
    const W = cardW();
    const centerIdx = Math.round(pos);
    cards.forEach((card, i) => {
      const off = i - pos;
      const abs = Math.abs(off);
      const sign = Math.sign(off);
      // 横向：第一步走满 centerSpacing，之后每步只走 spread —— 远卡被挤成一条排向边缘
      const x = sign * W * (abs <= 1
        ? abs * CENTER
        : CENTER + (abs - 1) * SPREAD);
      // 纵深：首步后退 DEPTH，之后缓增，远卡高度只略缩（参考图远卡几乎等高）
      const z = -W * (Math.min(abs, 1) * DEPTH + Math.max(abs - 1, 0) * 0.07);
      // 转角随距离饱和：|off|=1 → 48°，2 → 58°，4 → 64°，7 → 67°（72·a/(a+0.5)）
      const ry = -sign * TURN * abs / (abs + 0.5);
      card.style.transform =
        `translate(-50%,-50%) translateX(${x.toFixed(1)}px) translateZ(${z.toFixed(1)}px) rotateY(${ry.toFixed(2)}deg)`;
      card.style.zIndex = String(100 - Math.round(abs * 10));
      // 不淡出（参考图边缘出血仍实色）；只轻微压暗侧卡，标题只在近中心时显形
      card.style.filter = `brightness(${(1 - Math.min(abs, 4) * 0.045).toFixed(3)})`;
      card.style.setProperty("--cf-shade", String(Math.max(0, 1 - abs * 1.15)));
      card.classList.toggle("is-center", centerIdx === i);
      card.setAttribute("aria-hidden", abs > 7.6 ? "true" : "false");
    });
    dots.forEach((d, i) => d.classList.toggle("on", i === centerIdx));
  }

  // 弹簧积分：stiffness 170 / damping 27（ζ≈1.03，微过阻尼不回弹过头），与帧率无关
  function animate(t) {
    const dt = Math.min(0.032, Math.max(0.001, (t - lastT) / 1000 || 0.016));
    lastT = t;
    const accel = (target - pos) * 170 - vel * 27;
    vel += accel * dt;
    pos += vel * dt;
    if (Math.abs(target - pos) < 0.0008 && Math.abs(vel) < 0.004) {
      pos = target; vel = 0; render(); raf = null; return;
    }
    render();
    raf = requestAnimationFrame(animate);
  }
  function kick() {
    if (reduced) { pos = target; vel = 0; render(); return; }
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
  let dragging = false, startX = 0, startPos = 0, moved = 0;
  let lastX = 0, lastMoveT = 0, dragVel = 0; // 张/秒
  stage.addEventListener("pointerdown", (e) => {
    dragging = true; moved = 0; startX = lastX = e.clientX; startPos = pos;
    dragVel = 0; lastMoveT = performance.now();
    if (raf) { cancelAnimationFrame(raf); raf = null; }
    vel = 0;
    stage.setPointerCapture(e.pointerId);
    stage.classList.add("dragging");
  });
  stage.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const dx = e.clientX - startX;
    moved = Math.max(moved, Math.abs(dx));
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
    render();
  });
  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    stage.classList.remove("dragging");
    // 惯性投影 0.22 秒再取整；速度交给弹簧，松手不顿挫
    vel = Math.max(-6, Math.min(6, dragVel));
    go(Math.round(pos + vel * 0.22));
  };
  stage.addEventListener("pointerup", endDrag);
  stage.addEventListener("pointercancel", endDrag);

  // 点击：侧卡先转到中间，中间卡才进文章；拖动后不触发
  cards.forEach((card, i) => {
    card.addEventListener("click", (e) => {
      if (moved > 8 || Math.round(pos) !== i) { e.preventDefault(); if (moved <= 8) go(i); }
    });
  });

  // 滚轮：累积位移满一格切一张（触控板细滚不乱跳），横滚优先、纵滚放行页面
  let wheelAcc = 0, wheelLock = 0;
  stage.addEventListener("wheel", (e) => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return; // 纵向滚动不劫持
    e.preventDefault();
    const now = performance.now();
    if (now - wheelLock < 240) return;
    wheelAcc += e.deltaX;
    if (Math.abs(wheelAcc) < 42) return;
    wheelLock = now;
    go(Math.round(target) + (wheelAcc > 0 ? 1 : -1));
    wheelAcc = 0;
  }, { passive: false });

  addEventListener("resize", render);
  render();
})();

// Coverflow 立体轮播（纯 JS 3D）：中间大、两侧倾斜后退
// 拖动 / 滚轮 / 点击侧卡 / 方向键 / 左右按钮切换；点中间卡进文章
(() => {
  const root = document.querySelector(".coverflow");
  if (!root) return;
  const stage = root.querySelector(".cf-stage");
  const cards = [...root.querySelectorAll(".cf-card")];
  const dotsBox = root.querySelector(".cf-dots");
  if (!stage || cards.length < 2) return;

  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let pos = Math.min(2, cards.length - 1); // 当前连续位置（可为小数，拖动时）
  let target = pos;
  let raf = null;

  const dots = cards.map((_, i) => {
    const d = document.createElement("button");
    d.type = "button";
    d.className = "cf-dot";
    d.setAttribute("aria-label", `第 ${i + 1} 张`);
    d.addEventListener("click", () => go(i));
    dotsBox.appendChild(d);
    return d;
  });

  const spacing = () => Math.min(330, Math.max(210, stage.clientWidth * 0.34));

  function render() {
    const sp = spacing();
    cards.forEach((card, i) => {
      const off = i - pos;
      const abs = Math.abs(off);
      // 参考图角度：中间正对，邻卡半侧，越远越侧立成窄条、间距越挤
      const x = Math.sign(off) * (abs <= 1 ? abs * sp : sp + (abs - 1) * sp * 0.36);
      const z = -abs * 120;
      const ry = Math.max(-68, Math.min(68, -off * 56));
      const scale = Math.max(0.86, 1 - abs * 0.035);
      card.style.transform =
        `translate(-50%,-50%) translateX(${x}px) translateZ(${z}px) rotateY(${ry}deg) scale(${scale})`;
      card.style.zIndex = String(100 - Math.round(abs * 10));
      card.style.opacity = abs > 4.4 ? "0" : String(Math.max(0.55, 1 - abs * 0.12));
      card.style.pointerEvents = abs > 4.4 ? "none" : "auto";
      card.classList.toggle("is-center", Math.round(pos) === i);
      card.setAttribute("aria-hidden", abs > 4.4 ? "true" : "false");
    });
    dots.forEach((d, i) => d.classList.toggle("on", i === Math.round(pos)));
  }

  function animate() {
    const diff = target - pos;
    if (Math.abs(diff) < 0.001) { pos = target; render(); raf = null; return; }
    pos += diff * (reduced ? 1 : 0.14);
    render();
    raf = requestAnimationFrame(animate);
  }
  function go(i) {
    target = Math.max(0, Math.min(cards.length - 1, i));
    if (!raf) raf = requestAnimationFrame(animate);
  }

  root.querySelector(".cf-prev")?.addEventListener("click", () => go(Math.round(target) - 1));
  root.querySelector(".cf-next")?.addEventListener("click", () => go(Math.round(target) + 1));
  root.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") { e.preventDefault(); go(Math.round(target) - 1); }
    if (e.key === "ArrowRight") { e.preventDefault(); go(Math.round(target) + 1); }
  });

  // 拖动（鼠标 + 触摸统一走 Pointer Events）
  let dragging = false, startX = 0, startPos = 0, moved = 0;
  stage.addEventListener("pointerdown", (e) => {
    dragging = true; moved = 0; startX = e.clientX; startPos = pos;
    stage.setPointerCapture(e.pointerId);
    stage.classList.add("dragging");
  });
  stage.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const dx = e.clientX - startX;
    moved = Math.max(moved, Math.abs(dx));
    pos = Math.max(-0.6, Math.min(cards.length - 0.4, startPos - dx / spacing()));
    target = pos;
    render();
  });
  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    stage.classList.remove("dragging");
    go(Math.round(pos));
  };
  stage.addEventListener("pointerup", endDrag);
  stage.addEventListener("pointercancel", endDrag);

  // 点击：侧卡先转到中间，中间卡才进文章；拖动后不触发
  cards.forEach((card, i) => {
    card.addEventListener("click", (e) => {
      if (moved > 8 || Math.round(pos) !== i) { e.preventDefault(); if (moved <= 8) go(i); }
    });
  });

  // 滚轮：在 coverflow 上横向/纵向滚动都切换（节流一格一张）
  let wheelLock = 0;
  stage.addEventListener("wheel", (e) => {
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(d) < 4) return;
    e.preventDefault();
    const now = performance.now();
    if (now - wheelLock < 260) return;
    wheelLock = now;
    go(Math.round(target) + (d > 0 ? 1 : -1));
  }, { passive: false });

  addEventListener("resize", render);
  render();
})();

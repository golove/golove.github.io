/* 横向优先瀑布流：按文章顺序（DOM 顺序）逐张放入当前最短的一列，
   并列时优先最左列。第一行因此严格从左到右排满，之后每张都补到
   最矮的列顶，不会出现 CSS columns 先填满左列留下的大空块。 */
(function () {
  "use strict";
  var GAP = 22;
  var containers = Array.prototype.slice.call(document.querySelectorAll(".masonry"));
  if (!containers.length) return;

  function columnCount(width) {
    if (width > 900) return 3;
    if (width > 560) return 2;
    return 1;
  }

  function layout(container) {
    var cards = Array.prototype.slice.call(container.children).filter(function (el) {
      return el.classList && el.classList.contains("card");
    });
    if (!cards.length) return;
    var width = container.clientWidth;
    if (!width) return;
    var cols = columnCount(width);
    var colWidth = (width - GAP * (cols - 1)) / cols;

    /* 先定宽再量高：卡片高度取决于列宽（标题/摘要换行） */
    container.classList.add("is-ready");
    cards.forEach(function (card) { card.style.width = colWidth + "px"; });

    var heights = [];
    for (var i = 0; i < cols; i++) heights.push(0);

    cards.forEach(function (card) {
      /* 最短列；高度并列时取最左（横向优先） */
      var col = 0;
      for (var i = 1; i < cols; i++) {
        if (heights[i] < heights[col] - 0.5) col = i;
      }
      card.style.left = (col * (colWidth + GAP)) + "px";
      card.style.top = heights[col] + "px";
      heights[col] += card.offsetHeight + GAP;
    });

    container.style.height = Math.max.apply(null, heights) - GAP + "px";
  }

  var scheduled = false;
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(function () {
      scheduled = false;
      containers.forEach(layout);
    });
  }

  /* 图片加载/失败（失败时封面会被移除）、字体到位都会改变卡片高度，重排 */
  containers.forEach(function (container) {
    container.addEventListener("load", schedule, true);
    container.addEventListener("error", schedule, true);
  });
  window.addEventListener("resize", schedule, { passive: true });
  window.addEventListener("load", schedule);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(schedule);
  /* 兜底：个别封面图慢加载/被移除后再补排两次 */
  setTimeout(schedule, 400);
  setTimeout(schedule, 1500);

  schedule();
})();

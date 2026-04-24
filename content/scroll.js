// 滚动目标层：
// 优先选择“当前最可能被用户操作”的可滚动容器。
function isElementScrollable(el) {
  if (!el) return false;
  const style = window.getComputedStyle(el);
  const overflowY = style.overflowY;
  return (
    (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") &&
    el.scrollHeight > el.clientHeight + 4
  );
}

function pickBestScrollTarget() {
  // 打分策略：可滚动高度 + 可视尺寸，兼顾滚动空间与可见性。
  const rootScroller = document.scrollingElement || document.documentElement;
  let best = rootScroller;
  let bestScore = rootScroller.scrollHeight - rootScroller.clientHeight;

  const candidates = document.querySelectorAll("main, section, article, div");
  for (const el of candidates) {
    if (!isElementScrollable(el)) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width < 200 || rect.height < 120) continue;
    if (rect.bottom < 0 || rect.top > window.innerHeight) continue;
    const score = (el.scrollHeight - el.clientHeight) + rect.height * 0.15;
    if (score > bestScore) {
      best = el;
      bestScore = score;
    }
  }
  return best;
}

function getScrollTarget() {
  if (
    state.scrollTarget &&
    state.scrollTarget.isConnected &&
    (state.scrollTarget === document.scrollingElement || isElementScrollable(state.scrollTarget))
  ) {
    return state.scrollTarget;
  }
  state.scrollTarget = pickBestScrollTarget();
  return state.scrollTarget;
}

function performScrollBy(scrollX, scrollY) {
  const target = getScrollTarget();
  if (
    target &&
    target !== document.scrollingElement &&
    target !== document.documentElement
  ) {
    target.scrollBy({ left: scrollX, top: scrollY, behavior: "auto" });
    return;
  }
  window.scrollBy(scrollX, scrollY);
}

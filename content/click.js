// 点击执行层：
// 将手势点位映射为屏幕坐标，并模拟 Pointer/Mouse 点击事件。
function getClickPointFromLandmarks(landmarks) {
  const thumbTip = landmarks?.[4];
  const indexTip = landmarks?.[8];
  const anchor = landmarks?.[0];
  const basePoint =
    thumbTip && indexTip
      ? { x: (thumbTip.x + indexTip.x) / 2, y: (thumbTip.y + indexTip.y) / 2 }
      : indexTip || anchor;
  if (!basePoint) return null;
  const x = Math.max(1, Math.min(window.innerWidth - 1, basePoint.x * window.innerWidth));
  const y = Math.max(1, Math.min(window.innerHeight - 1, basePoint.y * window.innerHeight));
  return { x, y };
}

function simulateClickAtPoint(point) {
  if (!point) return false;
  const target = document.elementFromPoint(point.x, point.y);
  if (!target) return false;

  const eventInit = {
    bubbles: true,
    cancelable: true,
    view: window,
    clientX: point.x,
    clientY: point.y,
    button: 0,
  };

  if (typeof PointerEvent === "function") {
    target.dispatchEvent(new PointerEvent("pointerdown", eventInit));
  }
  target.dispatchEvent(new MouseEvent("mousedown", eventInit));
  if (typeof PointerEvent === "function") {
    target.dispatchEvent(new PointerEvent("pointerup", eventInit));
  }
  target.dispatchEvent(new MouseEvent("mouseup", eventInit));
  target.dispatchEvent(new MouseEvent("click", eventInit));
  return true;
}

function triggerTapByLandmarks(landmarks) {
  // 点击只在松手判定通过后调用；这里负责冷却与实际注入事件。
  const now = Date.now();
  if (now < state.clickCooldownUntil) return false;

  const clickPoint = getClickPointFromLandmarks(landmarks);
  const clicked = simulateClickAtPoint(clickPoint);
  state.clickCooldownUntil = now + CLICK_COOLDOWN_MS;
  state.targetVelocityX = 0;
  state.targetVelocityY = 0;
  if (clicked) {
    setOverlayStatus(`捏合点击成功（${Math.round(clickPoint.x)}, ${Math.round(clickPoint.y)}）`);
  }
  return clicked;
}

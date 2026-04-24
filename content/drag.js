// 拖拽滚动层：
// 负责速度平滑、摩擦衰减与 requestAnimationFrame 循环控制。
function stopDragLoopIfIdle() {
  if (
    Math.abs(state.dragVelocityX) < MIN_SCROLL_VELOCITY &&
    Math.abs(state.dragVelocityY) < MIN_SCROLL_VELOCITY
  ) {
    state.dragVelocityX = 0;
    state.dragVelocityY = 0;
    state.targetVelocityX = 0;
    state.targetVelocityY = 0;
    if (state.dragRafId != null) {
      cancelAnimationFrame(state.dragRafId);
      state.dragRafId = null;
    }
    return true;
  }
  return false;
}

function dragTick() {
  // 即使手势结束也做短暂减速，避免突兀停顿。
  state.dragRafId = null;

  if (!state.running || state.interactionState !== INTERACTION_DRAGGING) {
    state.targetVelocityX = 0;
    state.targetVelocityY = 0;
  }

  if (!state.hasVelocityInput) {
    state.targetVelocityX *= DRAG_FRICTION;
    state.targetVelocityY *= DRAG_FRICTION;
  }
  state.hasVelocityInput = false;

  state.dragVelocityX += (state.targetVelocityX - state.dragVelocityX) * DRAG_SMOOTHING;
  state.dragVelocityY += (state.targetVelocityY - state.dragVelocityY) * DRAG_SMOOTHING;

  performScrollBy(state.dragVelocityX, state.dragVelocityY);

  if (!stopDragLoopIfIdle()) {
    state.dragRafId = requestAnimationFrame(dragTick);
  }
}

function ensureDragLoop() {
  if (state.dragRafId != null) return;
  state.dragRafId = requestAnimationFrame(dragTick);
}

function applyDragScroll(deltaX, deltaY) {
  state.targetVelocityX = -deltaX * window.innerWidth * DRAG_SENSITIVITY;
  state.targetVelocityY = -deltaY * window.innerHeight * DRAG_SENSITIVITY;
  state.hasVelocityInput = true;
  ensureDragLoop();
}

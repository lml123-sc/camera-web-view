// 运行时共享状态仓库：
// 所有模块通过该对象协作，避免循环依赖。
let state = {
  running: false,
  overlayRoot: null,
  skeletonCanvas: null,
  skeletonCtx: null,
  statusEl: null,
  interactionState: INTERACTION_IDLE,
  pinchStartCenter: null,
  pinchLastCenter: null,
  pinchStartAt: 0,
  scrollTarget: null,
  dragVelocityX: 0,
  dragVelocityY: 0,
  targetVelocityX: 0,
  targetVelocityY: 0,
  dragRafId: null,
  hasVelocityInput: false,
  clickCooldownUntil: 0,
};

function resetTrackingState() {
  // 会话级重置：停止交互状态与速度，但保留 overlay DOM 引用。
  state.interactionState = INTERACTION_IDLE;
  state.pinchStartCenter = null;
  state.pinchLastCenter = null;
  state.pinchStartAt = 0;
  state.scrollTarget = null;
  state.clickCooldownUntil = 0;
  state.dragVelocityX = 0;
  state.dragVelocityY = 0;
  state.targetVelocityX = 0;
  state.targetVelocityY = 0;
  state.hasVelocityInput = false;
  if (state.dragRafId != null) {
    cancelAnimationFrame(state.dragRafId);
    state.dragRafId = null;
  }
}

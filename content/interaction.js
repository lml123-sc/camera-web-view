// 交互状态机核心：
// IDLE -> PINCH_CHECK -> DRAGGING
// 通过“捏合期间位移+时长”严格区分点击与拖拽。
function handleWorkerMessage(data) {
  if (!data || typeof data !== "object") return;

  if (data.type === "HAND_TRACKING_STATUS") {
    handleTrackingStatusEvent(data.phase);
    return;
  }

  if (data.type === "HAND_TRACKING_ERROR") {
    handleTrackingErrorEvent(data.message);
    return;
  }

  if (data.type !== "HAND_TRACKING_FRAME" || !state.running) return;

  const topGesture = data.topGesture || "";
  const topGestureScore = Number(data.topGestureScore || 0);
  const landmarks = data.landmarks;
  drawHandLandmarks(landmarks);

  const isPinching = isPinchGestureByLandmarks(landmarks);
  const center = getHandCenterFromLandmarks(landmarks);
  const now = Date.now();

  if (!center) {
    if (state.interactionState === INTERACTION_DRAGGING) {
      setOverlayStatus("手部丢失：已结束拖拽");
    }
    state.interactionState = INTERACTION_IDLE;
    state.pinchStartCenter = null;
    state.pinchLastCenter = null;
    state.pinchStartAt = 0;
    state.targetVelocityX = 0;
    state.targetVelocityY = 0;
    return;
  }

  if (state.interactionState === INTERACTION_IDLE) {
    if (isPinching) {
      state.interactionState = INTERACTION_PINCH_CHECK;
      state.pinchStartCenter = { ...center };
      state.pinchLastCenter = { ...center };
      state.pinchStartAt = now;
      setOverlayStatus("检测到捏合：判断点击/拖拽中");
    } else {
      setOverlayStatus(
        `捏合后松开=点击；捏合并移动=拖拽（当前：${topGesture || "未识别"} ${topGestureScore.toFixed(2)}）`
      );
    }
    return;
  }

  if (state.interactionState === INTERACTION_PINCH_CHECK) {
    // 判定窗口：捏合未松开时看位移是否越过拖拽阈值；松开时再决定是否点击。
    const startCenter = state.pinchStartCenter || center;
    const movedDistance = pointDistance(center, startCenter);
    if (isPinching) {
      if (movedDistance > DRAG_START_DISTANCE) {
        state.interactionState = INTERACTION_DRAGGING;
        state.pinchLastCenter = { ...center };
        setOverlayStatus("捏合位移超阈值：拖拽中");
      }
    } else {
      const pinchDuration = now - state.pinchStartAt;
      const canTap = movedDistance <= DRAG_START_DISTANCE && pinchDuration <= PINCH_TAP_MAX_DURATION_MS;
      if (canTap && triggerTapByLandmarks(landmarks)) {
        // 点击成功提示已在 triggerTapByLandmarks 处理
      } else if (canTap) {
        setOverlayStatus("检测到点击手势，但未命中可点击元素");
      } else {
        setOverlayStatus("松开捏合：未触发点击（位移或时长超阈值）");
      }
      state.interactionState = INTERACTION_IDLE;
      state.pinchStartCenter = null;
      state.pinchLastCenter = null;
      state.pinchStartAt = 0;
    }
    return;
  }

  if (state.interactionState !== INTERACTION_DRAGGING) return;

  if (isPinching) {
    // 拖拽阶段只消费增量位移，减少绝对坐标漂移带来的跳变。
    const lastCenter = state.pinchLastCenter || center;
    const deltaX = center.x - lastCenter.x;
    const deltaY = center.y - lastCenter.y;
    if (Math.abs(deltaX) > MIN_DRAG_MOVE || Math.abs(deltaY) > MIN_DRAG_MOVE) {
      applyDragScroll(deltaX, deltaY);
    }
    state.pinchLastCenter = { ...center };
    return;
  }

  state.interactionState = INTERACTION_IDLE;
  state.pinchStartCenter = null;
  state.pinchLastCenter = null;
  state.pinchStartAt = 0;
  state.targetVelocityX = 0;
  state.targetVelocityY = 0;
  setOverlayStatus("捏合松开：拖拽结束");
}

// 消息入口层：
// 负责把 runtime 消息路由到状态机和生命周期方法。
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (
    message?.type === "HAND_TRACKING_FRAME" ||
    message?.type === "HAND_TRACKING_STATUS" ||
    message?.type === "HAND_TRACKING_ERROR"
  ) {
    handleWorkerMessage(message);
    return;
  }

  if (!message || message.type !== "HAND_TRACKING_CONTROL") return;
  if (message.command === "start") {
    startTracking().then(sendResponse);
    return true;
  }
  if (message.command === "attach") {
    sendResponse(attachTrackingView());
    return;
  }
  if (message.command === "stop") {
    stopTracking().then(sendResponse);
    return true;
  }
  if (message.command === "detach") {
    sendResponse(detachTrackingView());
  }
});

window.addEventListener("beforeunload", () => {
  if (state.dragRafId != null) {
    cancelAnimationFrame(state.dragRafId);
    state.dragRafId = null;
  }
});

window.addEventListener("resize", () => {
  resizeSkeletonCanvas();
});

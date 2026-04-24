// Chrome runtime 通信薄封装层。
// 目的：把业务逻辑与 chrome.runtime API 解耦，便于测试/替换。
function sendRuntimeMessage(message) {
  return chrome.runtime.sendMessage(message);
}

function requestTrackingStart() {
  return sendRuntimeMessage({ type: "HAND_TRACKING_START" });
}

function requestTrackingStop() {
  return sendRuntimeMessage({ type: "HAND_TRACKING_STOP" });
}

function notifyTrackingStopSafely() {
  requestTrackingStop().catch(() => {});
}

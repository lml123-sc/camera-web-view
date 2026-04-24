// Worker 事件副作用层：
// 统一处理状态提示与错误降级逻辑。
function handleTrackingStatusEvent(phase) {
  if (phase === "camera") {
    setOverlayStatus("正在请求摄像头权限...");
  } else if (phase === "model") {
    setOverlayStatus("正在加载手势模型...");
  } else if (phase === "running") {
    setOverlayStatus("识别已启动，关闭 popup 也会继续");
  }
}

function handleTrackingErrorEvent(message) {
  state.running = false;
  setOverlayStatus(`启动失败：${message}`, true);
  notifyTrackingStopSafely();
}

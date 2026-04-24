// 页面可视化层：
// - 右上角状态浮层
// - 全屏骨架画布
// - 手部关键点绘制
function setOverlayStatus(msg, isError = false) {
  if (!state.statusEl) return;
  state.statusEl.textContent = msg;
  state.statusEl.style.color = isError ? "#fecaca" : "#bbf7d0";
}

function ensureOverlay() {
  // 懒创建：仅首次启动时注入 DOM，后续复用。
  if (state.overlayRoot) return;
  const root = document.createElement("div");
  root.style.position = "fixed";
  root.style.top = "12px";
  root.style.right = "12px";
  root.style.width = "280px";
  root.style.zIndex = "2147483647";
  root.style.background = "rgba(2,6,23,.85)";
  root.style.border = "1px solid #334155";
  root.style.borderRadius = "10px";
  root.style.padding = "8px";
  root.style.backdropFilter = "blur(4px)";
  root.style.pointerEvents = "none";

  const title = document.createElement("div");
  title.textContent = "Hand Tracking";
  title.style.fontSize = "12px";
  title.style.color = "#cbd5e1";
  title.style.marginBottom = "6px";

  const status = document.createElement("div");
  status.style.fontSize = "12px";
  status.style.marginTop = "2px";
  status.style.color = "#bbf7d0";
  status.textContent = "初始化中...";

  root.appendChild(title);
  root.appendChild(status);
  document.documentElement.appendChild(root);

  const skeletonCanvas = document.createElement("canvas");
  skeletonCanvas.style.position = "fixed";
  skeletonCanvas.style.inset = "0";
  skeletonCanvas.style.zIndex = "2147483646";
  skeletonCanvas.style.pointerEvents = "none";
  skeletonCanvas.style.background = "transparent";
  document.documentElement.appendChild(skeletonCanvas);

  state.overlayRoot = root;
  state.skeletonCanvas = skeletonCanvas;
  state.skeletonCtx = skeletonCanvas.getContext("2d");
  state.statusEl = status;
  resizeSkeletonCanvas();
}

function resizeSkeletonCanvas() {
  // 画布真实像素按 DPR 缩放，避免高分屏发虚。
  if (!state.skeletonCanvas || !state.skeletonCtx) return;
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const width = Math.max(1, Math.floor(window.innerWidth));
  const height = Math.max(1, Math.floor(window.innerHeight));
  state.skeletonCanvas.width = Math.floor(width * dpr);
  state.skeletonCanvas.height = Math.floor(height * dpr);
  state.skeletonCanvas.style.width = `${width}px`;
  state.skeletonCanvas.style.height = `${height}px`;
  state.skeletonCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function clearCanvas() {
  if (!state.skeletonCtx) return;
  state.skeletonCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
}

function drawHandLandmarks(landmarks) {
  clearCanvas();
  if (!landmarks?.length || !state.skeletonCtx) return;

  state.skeletonCtx.lineWidth = 3;
  state.skeletonCtx.strokeStyle = "#38bdf8";
  for (const [start, end] of HAND_CONNECTIONS) {
    const p1 = landmarks[start];
    const p2 = landmarks[end];
    if (!p1 || !p2) continue;
    state.skeletonCtx.beginPath();
    state.skeletonCtx.moveTo(p1.x * window.innerWidth, p1.y * window.innerHeight);
    state.skeletonCtx.lineTo(p2.x * window.innerWidth, p2.y * window.innerHeight);
    state.skeletonCtx.stroke();
  }

  state.skeletonCtx.fillStyle = "#f8fafc";
  for (const point of landmarks) {
    state.skeletonCtx.beginPath();
    state.skeletonCtx.arc(
      point.x * window.innerWidth,
      point.y * window.innerHeight,
      3.5,
      0,
      Math.PI * 2
    );
    state.skeletonCtx.fill();
  }
}

function removeOverlay() {
  if (state.overlayRoot) state.overlayRoot.remove();
  if (state.skeletonCanvas) state.skeletonCanvas.remove();
  state.overlayRoot = null;
  state.skeletonCanvas = null;
  state.skeletonCtx = null;
  state.statusEl = null;
}

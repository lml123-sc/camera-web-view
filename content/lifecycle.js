// 生命周期控制层：
// 对外提供 start/stop/attach/detach，管理会话与资源收敛。
async function startTracking() {
  if (state.running) return { ok: true };
  try {
    ensureOverlay();
    setOverlayStatus("正在启动手势引擎...");
    state.running = true;
    resetTrackingState();
    clearCanvas();

    const res = await requestTrackingStart();
    if (!res?.ok) {
      throw new Error(res?.error || "启动失败");
    }
    return { ok: true };
  } catch (err) {
    state.running = false;
    removeOverlay();
    const msg = err?.message || String(err);
    setOverlayStatus(`启动失败：${msg}`, true);
    const permIssue =
      err?.name === "NotAllowedError" ||
      /permission|dismissed|denied/i.test(msg);
    return {
      ok: false,
      error: msg,
      hint: permIssue
        ? "请先在扩展弹窗里允许摄像头；若仍失败，打开 chrome://settings/content/camera 检查是否阻止了本扩展。"
        : "请确认已允许摄像头权限，并刷新页面后重试。",
    };
  }
}

function attachTrackingView() {
  // attach 仅附加当前页面可视层，不重复启动后台引擎。
  ensureOverlay();
  clearCanvas();
  state.running = true;
  resetTrackingState();
  setOverlayStatus("识别会话已附加：此页面骨架已开启");
  return { ok: true };
}

function detachTrackingView() {
  state.running = false;
  resetTrackingState();
  removeOverlay();
  return { ok: true };
}

async function stopTracking() {
  state.running = false;
  resetTrackingState();
  await requestTrackingStop().catch(() => {});
  removeOverlay();
  return { ok: true };
}

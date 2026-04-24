const startBtn = document.getElementById("startBtn");
const stopBtn = document.getElementById("stopBtn");
const grantPageBtn = document.getElementById("grantPageBtn");
const statusText = document.getElementById("status");
const gestureStatus = document.getElementById("gestureStatus");

function setStatus(msg, isError = false) {
  statusText.textContent = msg;
  statusText.style.color = isError ? "#fca5a5" : "#86efac";
}

function setGestureStatus(msg, isError = false) {
  gestureStatus.textContent = msg;
  gestureStatus.style.color = isError ? "#fca5a5" : "#93c5fd";
}

async function getActiveTab() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  return tabs[0];
}

function isRestrictedUrl(url = "") {
  return (
    !url ||
    url.startsWith("chrome://") ||
    url.startsWith("edge://") ||
    url.startsWith("about:") ||
    url.startsWith("chrome-extension://") ||
    url.startsWith("devtools://")
  );
}

async function trySendCommand(tabId, command) {
  return chrome.tabs.sendMessage(tabId, {
    type: "HAND_TRACKING_CONTROL",
    command,
  });
}

async function ensureContentScript(tabId) {
  await chrome.scripting.executeScript({
    target: { tabId },
    files: [
      "content/constants.js",
      "content/state.js",
      "content/runtime.js",
      "content/overlay.js",
      "content/worker-events.js",
      "content/geometry.js",
      "content/click.js",
      "content/scroll.js",
      "content/drag.js",
      "content/interaction.js",
      "content/lifecycle.js",
      "content/messages.js",
    ],
  });
}

const STORAGE_KEY = "extCameraGranted";

async function sendCommand(command) {
  try {
    // 切勿在 popup 里调用 getUserMedia：系统权限框会抢走焦点导致 popup 关闭，
    // Chrome 会报 Permission dismissed 且常常不出现「询问」提示。
    if (command === "start") {
      const { [STORAGE_KEY]: granted } = await chrome.storage.local.get(
        STORAGE_KEY
      );
      if (!granted) {
        await chrome.tabs.create({
          url: chrome.runtime.getURL("camera-grant.html"),
          active: true,
        });
        setStatus("已打开「摄像头授权」标签页。", false);
        setGestureStatus(
          "请在该页点击按钮并允许摄像头；成功后关闭该页，再点一次「开启摄像头」。",
          false
        );
        return;
      }
    }

    const tab = await getActiveTab();
    const tabId = tab?.id;
    if (!tabId) {
      setStatus("未找到当前活动标签页。", true);
      return;
    }
    if (isRestrictedUrl(tab.url)) {
      setStatus("当前页面受限，无法使用。", true);
      setGestureStatus("请切到普通网页（http/https）再试。", true);
      return;
    }
    let response;
    try {
      response = await trySendCommand(tabId, command);
    } catch (_firstError) {
      await ensureContentScript(tabId);
      response = await trySendCommand(tabId, command);
    }

    if (!response?.ok) {
      setStatus(`操作失败：${response?.error || "未知错误"}`, true);
      if (response?.hint) {
        setGestureStatus(response.hint, true);
      }
      return;
    }

    if (command === "start") {
      setStatus("已启动：当前与新打开页面都会显示骨架。");
      setGestureStatus("关闭 popup 后仍会继续识别、拖拽和点击。");
    } else {
      setStatus("已停止所有页面的识别。");
      setGestureStatus("手势识别未启动。");
    }
  } catch (err) {
    setStatus("无法在当前页启动内容脚本。", true);
    setGestureStatus("请切换到普通网页并刷新后重试。", true);
  }
}

startBtn.addEventListener("click", () => sendCommand("start"));
stopBtn.addEventListener("click", () => sendCommand("stop"));
grantPageBtn?.addEventListener("click", async () => {
  await chrome.tabs.create({
    url: chrome.runtime.getURL("camera-grant.html"),
    active: true,
  });
  setStatus("已打开授权页。");
  setGestureStatus("在标签页内点击按钮完成授权。");
});

const OFFSCREEN_URL = chrome.runtime.getURL("offscreen.html");
let isTrackingRunning = false; // 全局识别会话状态（用于新页面自动附加）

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

async function sendControlToTab(tabId, command) {
  return chrome.tabs
    .sendMessage(tabId, { type: "HAND_TRACKING_CONTROL", command })
    .catch(() => {});
}

async function broadcastControl(command) {
  const tabs = await chrome.tabs.query({});
  await Promise.all(
    tabs
      .filter((tab) => tab.id != null && !isRestrictedUrl(tab.url))
      .map((tab) => sendControlToTab(tab.id, command))
  );
}

async function ensureOffscreen() {
  if (typeof chrome.runtime.getContexts === "function") {
    const contexts = await chrome.runtime.getContexts({
      contextTypes: ["OFFSCREEN_DOCUMENT"],
      documentUrls: [OFFSCREEN_URL],
    });
    if (contexts.length > 0) return;
  }
  try {
    await chrome.offscreen.createDocument({
      url: "offscreen.html",
      reasons: ["USER_MEDIA"],
      justification:
        "Camera access for MediaPipe hand gesture recognition on web pages",
    });
  } catch (e) {
    const msg = String(e?.message || e);
    if (msg.includes("only one") || msg.includes("Already")) return;
    throw e;
  }
}

async function closeOffscreen() {
  try {
    await chrome.offscreen.closeDocument();
  } catch (_) {
    /* already closed */
  }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === "HAND_TRACKING_RELAY_FROM_OFFSCREEN") {
    chrome.tabs.query({}).then((tabs) => {
      for (const tab of tabs) {
        if (tab.id == null || isRestrictedUrl(tab.url)) continue;
        chrome.tabs.sendMessage(tab.id, msg.payload).catch(() => {});
      }
    });
    return;
  }

  if (msg?.type === "HAND_TRACKING_START") {
    (async () => {
      try {
        const tabId = sender.tab?.id;
        if (tabId == null) {
          sendResponse({
            ok: false,
            error: "无法关联当前页面（请从普通网页打开扩展后再试）",
          });
          return;
        }
        await ensureOffscreen();
        const res = await chrome.runtime.sendMessage({
          type: "OFFSCREEN_START",
          tabId,
        });
        if (!res?.ok) {
          sendResponse({
            ok: false,
            error: res?.error || "离屏手势引擎启动失败",
          });
          return;
        }
        isTrackingRunning = true;
        await broadcastControl("attach");
        sendResponse({ ok: true });
      } catch (e) {
        sendResponse({ ok: false, error: e?.message || String(e) });
      }
    })();
    return true;
  }

  if (msg?.type === "HAND_TRACKING_STOP") {
    (async () => {
      try {
        await chrome.runtime.sendMessage({ type: "OFFSCREEN_STOP" }).catch(
          () => {}
        );
      } catch (_) {
        /* ignore */
      }
      isTrackingRunning = false;
      await broadcastControl("detach");
      await closeOffscreen();
      sendResponse({ ok: true });
    })();
    return true;
  }
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (!isTrackingRunning) return;
  if (changeInfo.status !== "complete") return;
  if (isRestrictedUrl(tab.url)) return;
  sendControlToTab(tabId, "attach");
});

/**
 * 在 Offscreen Document（USER_MEDIA）中运行摄像头 + MediaPipe，避免 iframe 内
 * getUserMedia 无用户手势失败，并与 content script 隔离世界 Wasm 问题解耦。
 */
const MODEL_ASSET_PATH = chrome.runtime.getURL(
  "vendor/mediapipe/models/gesture_recognizer.task"
);

let gestureRecognizer = null;
let stream = null;
let video = null;
let detectTimerId = null;
let lastVideoTime = -1;
let running = false;
let currentTabId = null;
const DETECT_INTERVAL_MS = 33;

function relay(payload) {
  if (currentTabId == null) return;
  chrome.runtime.sendMessage({
    type: "HAND_TRACKING_RELAY_FROM_OFFSCREEN",
    tabId: currentTabId,
    payload,
  });
}

async function ensureRecognizer() {
  if (gestureRecognizer) return;
  const moduleUrl = chrome.runtime.getURL("vendor/mediapipe/vision_bundle.mjs");
  const { FilesetResolver, GestureRecognizer } = await import(moduleUrl);
  const wasmRoot = chrome.runtime.getURL("vendor/mediapipe/wasm/");
  const vision = await FilesetResolver.forVisionTasks(wasmRoot);
  gestureRecognizer = await GestureRecognizer.createFromOptions(vision, {
    baseOptions: { modelAssetPath: MODEL_ASSET_PATH },
    runningMode: "VIDEO",
    numHands: 1,
  });
}

function runDetectionLoop() {
  if (!running || !stream || !video || !gestureRecognizer) return;
  if (video.readyState >= 2 && !video.paused && !video.ended) {
    if (video.currentTime !== lastVideoTime) {
      lastVideoTime = video.currentTime;
      const result = gestureRecognizer.recognizeForVideo(
        video,
        performance.now()
      );
      const topGestureObj = result.gestures?.[0]?.[0];
      const topGesture = topGestureObj?.categoryName || "";
      const topGestureScore = Number(topGestureObj?.score || 0);
      const landmarks = result.landmarks?.[0];
      relay({
        type: "HAND_TRACKING_FRAME",
        topGesture,
        topGestureScore,
        landmarks: landmarks
          ? landmarks.map((p) => ({ x: p.x, y: p.y, z: p.z }))
          : null,
      });
    }
  }
  detectTimerId = setTimeout(runDetectionLoop, DETECT_INTERVAL_MS);
}

function cleanupPartial() {
  if (detectTimerId) {
    clearTimeout(detectTimerId);
    detectTimerId = null;
  }
  if (stream) {
    stream.getTracks().forEach((t) => t.stop());
    stream = null;
  }
  if (video) {
    video.remove();
    video = null;
  }
  lastVideoTime = -1;
}

async function start(tabId) {
  if (running) return;
  currentTabId = tabId;
  running = true;
  try {
    relay({ type: "HAND_TRACKING_STATUS", phase: "camera" });
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user" },
      audio: false,
    });

    video = document.createElement("video");
    video.autoplay = true;
    video.muted = true;
    video.playsInline = true;
    video.style.cssText =
      "position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none;";
    video.srcObject = stream;
    document.body.appendChild(video);
    await video.play();

    relay({ type: "HAND_TRACKING_STATUS", phase: "model" });
    await ensureRecognizer();

    lastVideoTime = -1;
    relay({ type: "HAND_TRACKING_STATUS", phase: "running" });
    runDetectionLoop();
  } catch (err) {
    running = false;
    currentTabId = null;
    cleanupPartial();
    throw err;
  }
}

async function stop() {
  running = false;
  currentTabId = null;
  cleanupPartial();
  if (gestureRecognizer?.close) {
    try {
      await gestureRecognizer.close();
    } catch (_) {
      /* ignore */
    }
  }
  gestureRecognizer = null;
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === "OFFSCREEN_START") {
    start(msg.tabId)
      .then(() => sendResponse({ ok: true }))
      .catch((e) =>
        sendResponse({ ok: false, error: e?.message || String(e) })
      );
    return true;
  }
  if (msg?.type === "OFFSCREEN_STOP") {
    stop()
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: true }));
    return true;
  }
});

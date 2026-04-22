const STORAGE_KEY = "extCameraGranted";

document.getElementById("grantBtn").addEventListener("click", async () => {
  const msgEl = document.getElementById("msg");
  msgEl.textContent = "";
  msgEl.classList.remove("err");

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user" },
      audio: false,
    });
    stream.getTracks().forEach((t) => t.stop());
    await chrome.storage.local.set({ [STORAGE_KEY]: true });
    msgEl.textContent =
      "授权成功。请关闭本标签页，回到网页后再次点击扩展里的「开启摄像头」。";
  } catch (e) {
    msgEl.classList.add("err");
    msgEl.textContent =
      "失败：" +
      (e?.message || String(e)) +
      "。若浏览器未询问，请检查 chrome://settings/content/camera 是否允许本扩展。";
  }
});

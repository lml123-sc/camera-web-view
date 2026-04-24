// 几何工具层：
// 提供手势判定需要的距离与中心点计算。
function pointDistance(p1, p2) {
  if (!p1 || !p2) return Infinity;
  const dx = p1.x - p2.x;
  const dy = p1.y - p2.y;
  return Math.hypot(dx, dy);
}

function isPinchGestureByLandmarks(landmarks) {
  // 用“指尖距离 / 手掌参考长度”的比例做尺度归一，适配远近变化。
  if (!Array.isArray(landmarks) || landmarks.length < 10) return false;
  const thumbTip = landmarks[4];
  const indexTip = landmarks[8];
  const wrist = landmarks[0];
  const middleMcp = landmarks[9];
  const pinchDistance = pointDistance(thumbTip, indexTip);
  const palmReference = pointDistance(wrist, middleMcp);
  if (!Number.isFinite(pinchDistance) || !Number.isFinite(palmReference) || palmReference <= 0) {
    return false;
  }
  return pinchDistance / palmReference < PINCH_DISTANCE_RATIO;
}

function getHandCenterFromLandmarks(landmarks) {
  // 采用 wrist 与 middle MCP 中点，平衡稳定性与响应速度。
  if (!Array.isArray(landmarks) || landmarks.length < 10) return null;
  const wrist = landmarks[0];
  const middleMcp = landmarks[9];
  if (!wrist || !middleMcp) return null;
  return {
    x: (wrist.x + middleMcp.x) / 2,
    y: (wrist.y + middleMcp.y) / 2,
  };
}

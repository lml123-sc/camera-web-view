// 手势内容脚本共享常量：
// 1) 骨架绘制参数
// 2) 交互阈值（点击/拖拽判定）
// 3) 状态机枚举值
const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [0, 9], [9, 10], [10, 11], [11, 12],
  [0, 13], [13, 14], [14, 15], [15, 16],
  [0, 17], [17, 18], [18, 19], [19, 20],
];

const DRAG_SENSITIVITY = 2;
const MIN_DRAG_MOVE = 0.006;
const DRAG_SMOOTHING = 0.22;
const DRAG_FRICTION = 0.86;
const MIN_SCROLL_VELOCITY = 0.15;
const CLICK_COOLDOWN_MS = 500;
const PINCH_DISTANCE_RATIO = 0.52;
const DRAG_START_DISTANCE = 0.03;
const PINCH_TAP_MAX_DURATION_MS = 380;

const INTERACTION_IDLE = "IDLE";
const INTERACTION_PINCH_CHECK = "PINCH_CHECK";
const INTERACTION_DRAGGING = "DRAGGING";

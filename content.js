const HAND_CONNECTIONS = [ // 手部关键点连线定义（用于绘制骨架）
  [0, 1], [1, 2], [2, 3], [3, 4], // 拇指连线
  [0, 5], [5, 6], [6, 7], [7, 8], // 食指连线
  [0, 9], [9, 10], [10, 11], [11, 12], // 中指连线
  [0, 13], [13, 14], [14, 15], [15, 16], // 无名指连线
  [0, 17], [17, 18], [18, 19], [19, 20], // 小指连线
]; // 连线数组结束

const DRAG_SENSITIVITY = 2; // 拖拽灵敏度（越大滚动越快）
const MIN_WRIST_MOVE = 0.0075; // 手腕最小位移阈值（过滤抖动）
const DRAG_SMOOTHING = 0.22; // 拖拽速度平滑系数（越小越稳）
const DRAG_FRICTION = 0.86; // 未更新目标速度时的速度衰减
const MIN_SCROLL_VELOCITY = 0.15; // 最小滚动速度（低于则停止）
const CLICK_COOLDOWN_MS = 500; // 点击触发后的冷却时间
const PINCH_DISTANCE_RATIO = 0.52; // 捏合阈值（拇指-食指距离 / 手掌参考长度）
const FIST_TO_PINCH_WINDOW_MS = 1200; // 先握拳后捏合的有效窗口

let state = { // 运行时状态对象
  running: false, // 是否正在运行手势识别
  overlayRoot: null, // 右上角浮层根节点
  skeletonCanvas: null, // 页面骨架画布元素
  skeletonCtx: null, // 骨架画布 2D 上下文
  statusEl: null, // 状态文本节点
  previousWrist: null, // 上一帧手腕位置
  isFistDragging: false, // 当前是否处于握拳拖拽状态
  scrollTarget: null, // 当前选中的滚动目标容器
  dragVelocityX: 0, // 平滑后的横向滚动速度（px/frame）
  dragVelocityY: 0, // 平滑后的纵向滚动速度（px/frame）
  targetVelocityX: 0, // 当前目标横向速度（px/frame）
  targetVelocityY: 0, // 当前目标纵向速度（px/frame）
  dragRafId: null, // 拖拽滚动动画帧 ID
  hasVelocityInput: false, // 当前帧是否收到新的手势位移输入
  wasPinchLastFrame: false, // 上一帧是否为捏合状态
  lastFistAt: 0, // 最近一次识别到握拳的时间戳
  clickCooldownUntil: 0, // 点击冷却截止时间
}; // 状态对象结束

function setOverlayStatus(msg, isError = false) { // 更新浮层状态文案
  if (!state.statusEl) return; // 浮层还没创建就直接返回
  state.statusEl.textContent = msg; // 写入状态文本
  state.statusEl.style.color = isError ? "#fecaca" : "#bbf7d0"; // 根据是否错误设置颜色
} // setOverlayStatus 结束

function ensureOverlay() { // 确保浮层存在（不存在就创建）
  if (state.overlayRoot) return; // 已存在则不重复创建
  const root = document.createElement("div"); // 创建浮层根节点
  root.style.position = "fixed"; // 固定定位
  root.style.top = "12px"; // 距离顶部 12px
  root.style.right = "12px"; // 距离右侧 12px
  root.style.width = "280px"; // 固定宽度
  root.style.zIndex = "2147483647"; // 最高层级避免被遮挡
  root.style.background = "rgba(2,6,23,.85)"; // 半透明深色背景
  root.style.border = "1px solid #334155"; // 边框样式
  root.style.borderRadius = "10px"; // 圆角
  root.style.padding = "8px"; // 内边距
  root.style.backdropFilter = "blur(4px)"; // 背景模糊
  root.style.pointerEvents = "none"; // 不拦截页面鼠标事件

  const title = document.createElement("div"); // 创建标题节点
  title.textContent = "Hand Tracking"; // 标题文本
  title.style.fontSize = "12px"; // 标题字号
  title.style.color = "#cbd5e1"; // 标题颜色
  title.style.marginBottom = "6px"; // 标题下边距

  const status = document.createElement("div"); // 创建状态文本节点
  status.style.fontSize = "12px"; // 状态字号
  status.style.marginTop = "2px"; // 状态上边距
  status.style.color = "#bbf7d0"; // 状态默认颜色
  status.textContent = "初始化中..."; // 初始状态文本

  root.appendChild(title); // 挂载标题
  root.appendChild(status); // 挂载状态文本
  document.documentElement.appendChild(root); // 将浮层挂到页面根节点

  const skeletonCanvas = document.createElement("canvas"); // 创建页面骨架画布
  skeletonCanvas.style.position = "fixed"; // 固定定位覆盖页面
  skeletonCanvas.style.inset = "0"; // 铺满可视区域
  skeletonCanvas.style.zIndex = "2147483646"; // 比状态浮层低一层
  skeletonCanvas.style.pointerEvents = "none"; // 不拦截页面事件
  skeletonCanvas.style.background = "transparent"; // 透明背景
  document.documentElement.appendChild(skeletonCanvas); // 挂到页面根节点

  state.overlayRoot = root; // 保存浮层根节点引用
  state.skeletonCanvas = skeletonCanvas; // 保存骨架画布引用
  state.skeletonCtx = skeletonCanvas.getContext("2d"); // 获取并保存 2D 上下文
  state.statusEl = status; // 保存状态节点引用
  resizeSkeletonCanvas(); // 根据窗口尺寸初始化画布分辨率
} // ensureOverlay 结束

function resizeSkeletonCanvas() { // 让骨架画布分辨率与视口同步
  if (!state.skeletonCanvas || !state.skeletonCtx) return; // 画布未初始化则跳过
  const dpr = Math.max(1, window.devicePixelRatio || 1); // 获取设备像素比
  const width = Math.max(1, Math.floor(window.innerWidth)); // 视口宽度
  const height = Math.max(1, Math.floor(window.innerHeight)); // 视口高度
  state.skeletonCanvas.width = Math.floor(width * dpr); // 设置真实像素宽
  state.skeletonCanvas.height = Math.floor(height * dpr); // 设置真实像素高
  state.skeletonCanvas.style.width = `${width}px`; // 设置 CSS 宽
  state.skeletonCanvas.style.height = `${height}px`; // 设置 CSS 高
  state.skeletonCtx.setTransform(dpr, 0, 0, dpr, 0, 0); // 让绘图坐标使用 CSS 像素
} // resizeSkeletonCanvas 结束

function clearCanvas() { // 清空骨架画布
  if (!state.skeletonCtx) return; // 无上下文时跳过
  state.skeletonCtx.clearRect(0, 0, window.innerWidth, window.innerHeight); // 清理可视区域
} // clearCanvas 结束

function drawHandLandmarks(landmarks) { // 绘制手部骨架与关键点
  clearCanvas(); // 每次先清屏
  if (!landmarks?.length || !state.skeletonCtx) return; // 数据或上下文无效时退出

  state.skeletonCtx.lineWidth = 3; // 骨架线宽
  state.skeletonCtx.strokeStyle = "#38bdf8"; // 骨架线颜色
  for (const [start, end] of HAND_CONNECTIONS) { // 遍历每一条骨架连线
    const p1 = landmarks[start]; // 取起点
    const p2 = landmarks[end]; // 取终点
    if (!p1 || !p2) continue; // 点缺失时跳过
    state.skeletonCtx.beginPath(); // 新路径
    state.skeletonCtx.moveTo(p1.x * window.innerWidth, p1.y * window.innerHeight); // 移动到起点像素坐标
    state.skeletonCtx.lineTo(p2.x * window.innerWidth, p2.y * window.innerHeight); // 连到终点像素坐标
    state.skeletonCtx.stroke(); // 绘制线段
  } // 连线绘制结束

  state.skeletonCtx.fillStyle = "#f8fafc"; // 关键点颜色
  for (const point of landmarks) { // 遍历关键点
    state.skeletonCtx.beginPath(); // 新路径
    state.skeletonCtx.arc( // 画圆点
      point.x * window.innerWidth, // 圆心 x
      point.y * window.innerHeight, // 圆心 y
      3.5, // 半径
      0, // 起始角
      Math.PI * 2 // 结束角
    ); // arc 参数结束
    state.skeletonCtx.fill(); // 填充圆点
  } // 点绘制结束
} // drawHandLandmarks 结束

function pointDistance(p1, p2) { // 计算两点欧氏距离
  if (!p1 || !p2) return Infinity; // 点缺失时返回无穷大
  const dx = p1.x - p2.x; // x 方向差值
  const dy = p1.y - p2.y; // y 方向差值
  return Math.hypot(dx, dy); // 返回距离
} // pointDistance 结束

function isFistGestureName(name) { // 通过模型返回的手势名判断是否握拳
  const normalized = String(name || "").toLowerCase(); // 转成小写字符串
  return ( // 只要包含任一关键词即可判定
    normalized.includes("closed_fist") || // 官方常见标签 1
    normalized.includes("closed fist") || // 官方常见标签 2
    normalized.includes("fist") || // 通用 fist 关键词
    normalized.includes("grab") // 抓握关键词
  ); // 返回布尔结果
} // isFistGestureName 结束

function isClosedFistByLandmarks(landmarks) { // 通过关键点几何关系兜底判断握拳
  if (!Array.isArray(landmarks) || landmarks.length < 21) return false; // 关键点数量不足直接 false
  const wrist = landmarks[0]; // 手腕点
  const fingerTips = [4, 8, 12, 16, 20]; // 五指指尖索引
  const fingerMcps = [2, 5, 9, 13, 17]; // 五指掌指关节索引
  let foldedCount = 0; // 已折叠手指数
  for (let i = 0; i < fingerTips.length; i += 1) { // 遍历五根手指
    const tip = landmarks[fingerTips[i]]; // 当前手指指尖
    const mcp = landmarks[fingerMcps[i]]; // 当前手指掌指关节
    const tipToWrist = pointDistance(tip, wrist); // 指尖到手腕距离
    const mcpToWrist = pointDistance(mcp, wrist); // 掌指关节到手腕距离
    if (tipToWrist < mcpToWrist * 1.22) { // 指尖靠近手腕则认为该指弯曲
      foldedCount += 1; // 折叠计数 +1
    } // 当前手指判断结束
  } // 五指遍历结束
  return foldedCount >= 4; // 至少四指弯曲才视为握拳
} // isClosedFistByLandmarks 结束

function removeOverlay() { // 移除浮层并清空相关引用
  if (state.overlayRoot) { // 浮层存在时
    state.overlayRoot.remove(); // 从 DOM 删除浮层
  } // 删除分支结束
  if (state.skeletonCanvas) { // 页面骨架画布存在时
    state.skeletonCanvas.remove(); // 从 DOM 删除骨架画布
  } // 删除分支结束
  state.overlayRoot = null; // 清空浮层根引用
  state.skeletonCanvas = null; // 清空骨架画布引用
  state.skeletonCtx = null; // 清空上下文引用
  state.statusEl = null; // 清空状态节点引用
} // removeOverlay 结束

function getClickPointFromLandmarks(landmarks) { // 将关键点转换为页面点击坐标
  const thumbTip = landmarks?.[4]; // 拇指指尖
  const indexTip = landmarks?.[8]; // 食指指尖
  const anchor = landmarks?.[0]; // 手腕兜底点
  const basePoint = // 捏合点击优先使用两指中点
    thumbTip && indexTip
      ? { x: (thumbTip.x + indexTip.x) / 2, y: (thumbTip.y + indexTip.y) / 2 }
      : indexTip || anchor;
  if (!basePoint) return null; // 没有可用点位则返回 null
  const x = Math.max(1, Math.min(window.innerWidth - 1, basePoint.x * window.innerWidth)); // 限制在视口内
  const y = Math.max(1, Math.min(window.innerHeight - 1, basePoint.y * window.innerHeight)); // 限制在视口内
  return { x, y }; // 返回点击坐标
} // getClickPointFromLandmarks 结束

function simulateClickAtPoint(point) { // 在指定坐标模拟点击
  if (!point) return false; // 坐标无效直接失败
  const target = document.elementFromPoint(point.x, point.y); // 找到坐标下元素
  if (!target) return false; // 没有命中元素则失败

  const eventInit = { // 鼠标事件参数
    bubbles: true, // 允许冒泡
    cancelable: true, // 允许阻止默认行为
    view: window, // 事件所属窗口
    clientX: point.x, // 点击 x 坐标
    clientY: point.y, // 点击 y 坐标
    button: 0, // 左键
  }; // 事件参数结束

  if (typeof PointerEvent === "function") { // 支持 PointerEvent 时补齐指针事件
    target.dispatchEvent(new PointerEvent("pointerdown", eventInit)); // 注入指针按下
  } // pointerdown 分支结束
  target.dispatchEvent(new MouseEvent("mousedown", eventInit)); // 注入鼠标按下
  if (typeof PointerEvent === "function") { // 支持 PointerEvent 时补齐指针事件
    target.dispatchEvent(new PointerEvent("pointerup", eventInit)); // 注入指针抬起
  } // pointerup 分支结束
  target.dispatchEvent(new MouseEvent("mouseup", eventInit)); // 注入鼠标抬起
  target.dispatchEvent(new MouseEvent("click", eventInit)); // 注入点击事件
  return true; // 返回成功
} // simulateClickAtPoint 结束

function isElementScrollable(el) { // 判断元素是否可纵向滚动
  if (!el) return false; // 元素不存在直接 false
  const style = window.getComputedStyle(el); // 获取计算样式
  const overflowY = style.overflowY; // 读取 overflow-y
  const canScrollY = // 组合判断是否可滚动
    (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") && // overflow 允许滚动
    el.scrollHeight > el.clientHeight + 4; // 内容高度确实大于容器高度
  return canScrollY; // 返回判断结果
} // isElementScrollable 结束

function pickBestScrollTarget() { // 从页面里挑选最合适的滚动容器
  const rootScroller = document.scrollingElement || document.documentElement; // 根滚动容器
  let best = rootScroller; // 默认目标为根滚动容器
  let bestScore = rootScroller.scrollHeight - rootScroller.clientHeight; // 默认评分

  const candidates = document.querySelectorAll("main, section, article, div"); // 候选容器集合
  for (const el of candidates) { // 遍历候选容器
    if (!isElementScrollable(el)) continue; // 不可滚动则跳过
    const rect = el.getBoundingClientRect(); // 读取候选容器可视区域
    if (rect.width < 200 || rect.height < 120) continue; // 太小容器跳过
    if (rect.bottom < 0 || rect.top > window.innerHeight) continue; // 不在可视区跳过
    const score = (el.scrollHeight - el.clientHeight) + rect.height * 0.15; // 计算容器评分
    if (score > bestScore) { // 分数更高则更新目标
      best = el; // 记录更优容器
      bestScore = score; // 更新最佳分数
    } // 更新分支结束
  } // 候选遍历结束
  return best; // 返回最优滚动容器
} // pickBestScrollTarget 结束

function getScrollTarget() { // 获取当前有效滚动目标（含缓存）
  if ( // 缓存目标可用则直接复用
    state.scrollTarget && // 已有缓存目标
    state.scrollTarget.isConnected && // 目标仍在文档中
    (state.scrollTarget === document.scrollingElement || // 缓存目标是根滚动容器
      isElementScrollable(state.scrollTarget)) // 或者缓存目标仍可滚动
  ) { // 条件结束
    return state.scrollTarget; // 返回缓存目标
  } // 缓存不可用分支结束
  state.scrollTarget = pickBestScrollTarget(); // 重新选择并缓存目标
  return state.scrollTarget; // 返回新目标
} // getScrollTarget 结束

function performScrollBy(scrollX, scrollY) { // 实际执行滚动（内部容器或页面）
  const target = getScrollTarget(); // 获取滚动目标
  if ( // 如果目标是页面内部可滚动容器
    target && // 目标存在
    target !== document.scrollingElement && // 目标不是根滚动元素
    target !== document.documentElement // 目标不是 html 根节点
  ) { // 条件结束
    target.scrollBy({ left: scrollX, top: scrollY, behavior: "auto" }); // 对容器本身滚动
    return; // 已处理则返回
  } // 内部容器分支结束
  window.scrollBy(scrollX, scrollY); // 回退到窗口滚动
} // performScrollBy 结束

function stopDragLoopIfIdle() { // 速度很低时停止动画帧循环
  if ( // 横纵速度均很小
    Math.abs(state.dragVelocityX) < MIN_SCROLL_VELOCITY &&
    Math.abs(state.dragVelocityY) < MIN_SCROLL_VELOCITY
  ) { // 条件结束
    state.dragVelocityX = 0; // 归零横向速度
    state.dragVelocityY = 0; // 归零纵向速度
    state.targetVelocityX = 0; // 归零横向目标速度
    state.targetVelocityY = 0; // 归零纵向目标速度
    if (state.dragRafId != null) { // 若已注册动画帧
      cancelAnimationFrame(state.dragRafId); // 取消动画帧
      state.dragRafId = null; // 清空动画帧 ID
    } // 取消分支结束
    return true; // 返回已停止
  } // 低速分支结束
  return false; // 返回未停止
} // stopDragLoopIfIdle 结束

function dragTick() { // 拖拽动画循环（统一节奏滚动）
  state.dragRafId = null; // 先清空，便于后续安全重入

  if (!state.running || !state.isFistDragging) { // 非运行或非拖拽时只做减速收尾
    state.targetVelocityX = 0; // 目标横向速度置零
    state.targetVelocityY = 0; // 目标纵向速度置零
  } // 非拖拽分支结束

  if (!state.hasVelocityInput) { // 本帧没有新输入时衰减目标速度，避免突兀
    state.targetVelocityX *= DRAG_FRICTION; // 衰减横向目标速度
    state.targetVelocityY *= DRAG_FRICTION; // 衰减纵向目标速度
  } // 衰减分支结束
  state.hasVelocityInput = false; // 重置输入标记，等待下一帧写入

  state.dragVelocityX += (state.targetVelocityX - state.dragVelocityX) * DRAG_SMOOTHING; // 平滑跟随横向速度
  state.dragVelocityY += (state.targetVelocityY - state.dragVelocityY) * DRAG_SMOOTHING; // 平滑跟随纵向速度

  performScrollBy(state.dragVelocityX, state.dragVelocityY); // 执行本帧滚动

  if (!stopDragLoopIfIdle()) { // 仍有速度时继续下一帧
    state.dragRafId = requestAnimationFrame(dragTick); // 注册下一帧
  } // 继续循环分支结束
} // dragTick 结束

function ensureDragLoop() { // 确保拖拽动画循环已启动
  if (state.dragRafId != null) return; // 已启动则不重复注册
  state.dragRafId = requestAnimationFrame(dragTick); // 启动动画循环
} // ensureDragLoop 结束

function applyDragScroll(deltaX, deltaY) { // 根据手腕位移执行滚动
  state.targetVelocityX = -deltaX * window.innerWidth * DRAG_SENSITIVITY; // 写入目标横向速度
  state.targetVelocityY = -deltaY * window.innerHeight * DRAG_SENSITIVITY; // 写入目标纵向速度
  state.hasVelocityInput = true; // 标记本帧有新输入
  ensureDragLoop(); // 启动平滑滚动循环
} // applyDragScroll 结束

function isPinchGestureByLandmarks(landmarks) { // 通过关键点判断是否捏合（拇指和食指靠近）
  if (!Array.isArray(landmarks) || landmarks.length < 10) return false; // 数据不足无法判断
  const thumbTip = landmarks[4]; // 拇指指尖
  const indexTip = landmarks[8]; // 食指指尖
  const wrist = landmarks[0]; // 手腕
  const middleMcp = landmarks[9]; // 中指掌指关节（手掌参考点）
  const pinchDistance = pointDistance(thumbTip, indexTip); // 两指距离
  const palmReference = pointDistance(wrist, middleMcp); // 手掌参考长度
  if (!Number.isFinite(pinchDistance) || !Number.isFinite(palmReference) || palmReference <= 0) { // 异常值保护
    return false; // 数据异常直接 false
  } // 保护分支结束
  return pinchDistance / palmReference < PINCH_DISTANCE_RATIO; // 距离比低于阈值即视为捏合
} // isPinchGestureByLandmarks 结束

function detectPinchClick(landmarks, isFist) { // 识别“先握拳后捏合”点击（上升沿触发一次）
  const now = Date.now(); // 当前时间戳
  if (isFist) { // 只记录握拳时间，不允许在握拳状态下点击
    state.lastFistAt = now; // 更新最近握拳时间
    state.wasPinchLastFrame = false; // 避免握拳期间误触发捏合上升沿
    return false; // 握拳中不触发点击
  } // 握拳分支结束

  if (now - state.lastFistAt > FIST_TO_PINCH_WINDOW_MS) { // 超过“先握拳后捏合”时间窗
    state.wasPinchLastFrame = false; // 重置捏合边沿状态
    return false; // 直接跳过点击检测
  } // 时间窗分支结束

  const isPinching = isPinchGestureByLandmarks(landmarks); // 当前帧是否捏合
  if (!isPinching) { // 非捏合帧
    state.wasPinchLastFrame = false; // 标记上一帧非捏合
    return false; // 本帧不触发点击
  } // 非捏合分支结束

  if (state.wasPinchLastFrame) return false; // 仅在捏合上升沿触发
  state.wasPinchLastFrame = true; // 记录上一帧捏合
  if (now < state.clickCooldownUntil) return false; // 冷却中不处理

  const clickPoint = getClickPointFromLandmarks(landmarks); // 取点击点位
  const clicked = simulateClickAtPoint(clickPoint); // 执行点击
  state.clickCooldownUntil = now + CLICK_COOLDOWN_MS; // 设置冷却时间
  state.previousWrist = null; // 点击后清理拖拽参考点，避免瞬移滚动
  state.targetVelocityX = 0; // 清空目标横向速度
  state.targetVelocityY = 0; // 清空目标纵向速度
  if (clicked) { // 点击成功时给提示
    setOverlayStatus(`捏合点击成功（${Math.round(clickPoint.x)}, ${Math.round(clickPoint.y)}）`); // 展示点击坐标
  } // 提示分支结束
  return clicked; // 返回是否点击成功
} // detectPinchClick 结束

function handleWorkerMessage(data) { // 处理后台识别线程发回的消息
  if (!data || typeof data !== "object") return; // 非对象消息直接忽略

  if (data.type === "HAND_TRACKING_STATUS") { // 状态消息分支
    if (data.phase === "camera") { // 正在申请摄像头阶段
      setOverlayStatus("正在请求摄像头权限..."); // 更新状态提示
    } else if (data.phase === "model") { // 正在加载模型阶段
      setOverlayStatus("正在加载手势模型..."); // 更新状态提示
    } else if (data.phase === "running") { // 已开始识别阶段
      setOverlayStatus("识别已启动，关闭 popup 也会继续"); // 更新状态提示
    } // 状态子分支结束
    return; // 状态消息处理完毕
  } // 状态分支结束

  if (data.type === "HAND_TRACKING_ERROR") { // 错误消息分支
    state.running = false; // 标记为已停止
    setOverlayStatus(`启动失败：${data.message}`, true); // 在浮层显示错误
    chrome.runtime.sendMessage({ type: "HAND_TRACKING_STOP" }).catch(() => {}); // 通知后台停止（忽略异常）
    return; // 错误处理结束
  } // 错误分支结束

  if (data.type === "HAND_TRACKING_FRAME" && state.running) { // 帧数据分支（仅在运行时处理）
    const topGesture = data.topGesture || ""; // 读取模型最高分手势名
    const topGestureScore = Number(data.topGestureScore || 0); // 读取模型最高分手势置信度
    const landmarks = data.landmarks; // 读取关键点数组
    drawHandLandmarks(landmarks); // 在浮层绘制骨架

    const isFist = // 最终握拳判定（标签 + 几何兜底）
      landmarks?.length && // 关键点有效
      (isFistGestureName(topGesture) || isClosedFistByLandmarks(landmarks)); // 任一判定满足即可
    const clickedByPinch = detectPinchClick(landmarks, isFist); // 先处理“先握拳后捏合”点击

    if (isFist && !clickedByPinch) { // 识别为握拳且未触发捏合点击
      const wrist = landmarks[0]; // 当前帧手腕点
      if (state.previousWrist) { // 只有有上一帧才计算位移
        const deltaX = wrist.x - state.previousWrist.x; // x 位移
        const deltaY = wrist.y - state.previousWrist.y; // y 位移
        if ( // 位移超过阈值才触发滚动
          Math.abs(deltaX) > MIN_WRIST_MOVE || // x 位移达到阈值
          Math.abs(deltaY) > MIN_WRIST_MOVE // y 位移达到阈值
        ) { // 条件结束
          applyDragScroll(deltaX, deltaY); // 执行拖拽滚动
        } // 滚动分支结束
      } // 位移计算分支结束
      state.previousWrist = wrist; // 更新上一帧手腕
      if (!state.isFistDragging) { // 从非拖拽切到拖拽时更新提示
        state.isFistDragging = true; // 标记拖拽中
        setOverlayStatus("检测到握拳：拖拽中"); // 更新状态文本
      } // 状态切换分支结束
    } else { // 非握拳分支
      state.previousWrist = null; // 清空上一帧手腕（避免跨状态突变）
      state.targetVelocityX = 0; // 松手后目标横向速度归零
      state.targetVelocityY = 0; // 松手后目标纵向速度归零
      if (state.isFistDragging) { // 如果刚结束拖拽
        setOverlayStatus("握拳结束：已停止拖拽"); // 提示停止拖拽
      } else { // 始终未进入拖拽
        setOverlayStatus( // 显示当前识别结果帮助调试
          `请握拳并移动手进行拖拽；先握拳后捏合可点击（当前：${topGesture || "未识别"} ${topGestureScore.toFixed(2)}）`
        ); // 模板字符串结束
      } // 提示分支结束
      state.isFistDragging = false; // 置为非拖拽状态
    } // 握拳分支结束
  } // 帧消息分支结束
} // handleWorkerMessage 结束

async function startTracking() { // 启动识别流程
  if (state.running) { // 已在运行时直接返回成功
    return { ok: true }; // 返回统一成功结果
  } // 重复启动分支结束
  try { // 启动主流程
    ensureOverlay(); // 确保浮层已创建
    setOverlayStatus("正在启动手势引擎..."); // 设置启动中提示
    state.running = true; // 标记运行状态
    state.previousWrist = null; // 重置上一帧手腕
    state.isFistDragging = false; // 重置拖拽状态
    state.scrollTarget = null; // 清空滚动目标缓存
    state.wasPinchLastFrame = false; // 重置捏合边沿状态
    state.lastFistAt = 0; // 清空握拳时间
    state.clickCooldownUntil = 0; // 清空点击冷却
    state.dragVelocityX = 0; // 清空横向速度
    state.dragVelocityY = 0; // 清空纵向速度
    state.targetVelocityX = 0; // 清空目标横向速度
    state.targetVelocityY = 0; // 清空目标纵向速度
    state.hasVelocityInput = false; // 重置速度输入标记
    if (state.dragRafId != null) { // 若已有动画帧任务
      cancelAnimationFrame(state.dragRafId); // 取消动画帧
      state.dragRafId = null; // 清空动画帧 ID
    } // 清理分支结束
    clearCanvas(); // 清空画布

    const res = await chrome.runtime.sendMessage({ // 请求后台启动识别
      type: "HAND_TRACKING_START", // 启动命令类型
    }); // 等待后台响应
    if (!res?.ok) { // 后台返回失败
      throw new Error(res?.error || "启动失败"); // 抛出错误进入 catch
    } // 启动失败分支结束
    return { ok: true }; // 启动成功
  } catch (err) { // 启动异常处理
    state.running = false; // 回滚运行状态
    removeOverlay(); // 移除浮层
    const msg = err?.message || String(err); // 归一化错误信息
    setOverlayStatus(`启动失败：${msg}`, true); // 显示错误
    const permIssue = // 判断是否权限类问题
      err?.name === "NotAllowedError" || // 标准权限拒绝错误
      /permission|dismissed|denied/i.test(msg); // 关键字匹配
    return { // 返回统一错误结构
      ok: false, // 失败标记
      error: msg, // 错误文本
      hint: permIssue // 根据错误类型给出提示
        ? "请先在扩展弹窗里允许摄像头；若仍失败，打开 chrome://settings/content/camera 检查是否阻止了本扩展。"
        : "请确认已允许摄像头权限，并刷新页面后重试。",
    }; // 错误返回结束
  } // catch 结束
} // startTracking 结束

function attachTrackingView() { // 附加到已运行识别会话（不重复启动引擎）
  ensureOverlay(); // 确保骨架与状态层存在
  clearCanvas(); // 清空旧画面
  state.running = true; // 标记运行中，允许接收帧并绘制
  state.previousWrist = null; // 重置上一帧手腕
  state.isFistDragging = false; // 重置拖拽状态
  state.scrollTarget = null; // 清空滚动目标缓存
  state.wasPinchLastFrame = false; // 重置捏合边沿状态
  state.lastFistAt = 0; // 清空握拳时间
  state.clickCooldownUntil = 0; // 清空点击冷却
  state.dragVelocityX = 0; // 清空横向速度
  state.dragVelocityY = 0; // 清空纵向速度
  state.targetVelocityX = 0; // 清空目标横向速度
  state.targetVelocityY = 0; // 清空目标纵向速度
  state.hasVelocityInput = false; // 重置速度输入标记
  if (state.dragRafId != null) { // 若动画帧还在运行
    cancelAnimationFrame(state.dragRafId); // 取消动画帧
    state.dragRafId = null; // 清空动画帧 ID
  } // 清理分支结束
  setOverlayStatus("识别会话已附加：此页面骨架已开启"); // 显示附加成功提示
  return { ok: true }; // 返回成功
} // attachTrackingView 结束

function detachTrackingView() { // 从识别会话分离（仅清理本页 UI）
  state.running = false; // 标记停止
  state.previousWrist = null; // 清空上一帧手腕
  state.isFistDragging = false; // 清空拖拽状态
  state.scrollTarget = null; // 清空滚动目标缓存
  state.wasPinchLastFrame = false; // 重置捏合边沿状态
  state.lastFistAt = 0; // 清空握拳时间
  state.clickCooldownUntil = 0; // 清空点击冷却
  state.dragVelocityX = 0; // 清空横向速度
  state.dragVelocityY = 0; // 清空纵向速度
  state.targetVelocityX = 0; // 清空目标横向速度
  state.targetVelocityY = 0; // 清空目标纵向速度
  state.hasVelocityInput = false; // 重置速度输入标记
  if (state.dragRafId != null) { // 若动画帧还在运行
    cancelAnimationFrame(state.dragRafId); // 取消动画帧
    state.dragRafId = null; // 清空动画帧 ID
  } // 清理分支结束
  removeOverlay(); // 移除本页骨架与状态层
  return { ok: true }; // 返回成功
} // detachTrackingView 结束

async function stopTracking() { // 停止识别流程
  state.running = false; // 标记停止
  state.previousWrist = null; // 清空上一帧手腕
  state.isFistDragging = false; // 清空拖拽状态
  state.scrollTarget = null; // 清空滚动目标缓存
  state.wasPinchLastFrame = false; // 重置捏合边沿状态
  state.lastFistAt = 0; // 清空握拳时间
  state.clickCooldownUntil = 0; // 清空点击冷却
  state.dragVelocityX = 0; // 清空横向速度
  state.dragVelocityY = 0; // 清空纵向速度
  state.targetVelocityX = 0; // 清空目标横向速度
  state.targetVelocityY = 0; // 清空目标纵向速度
  state.hasVelocityInput = false; // 重置速度输入标记
  if (state.dragRafId != null) { // 若动画帧还在运行
    cancelAnimationFrame(state.dragRafId); // 取消动画帧
    state.dragRafId = null; // 清空动画帧 ID
  } // 清理分支结束

  await chrome.runtime.sendMessage({ type: "HAND_TRACKING_STOP" }).catch( // 通知后台停止
    () => {} // 忽略停止阶段异常
  ); // 等待停止消息完成
  removeOverlay(); // 移除浮层
  return { ok: true }; // 返回成功
} // stopTracking 结束

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => { // 监听扩展消息（后台与 popup）
  if ( // 识别线程数据消息分支
    message?.type === "HAND_TRACKING_FRAME" || // 帧数据消息
    message?.type === "HAND_TRACKING_STATUS" || // 状态消息
    message?.type === "HAND_TRACKING_ERROR" // 错误消息
  ) { // 条件结束
    handleWorkerMessage(message); // 交给统一处理器
    return; // 处理完成
  } // 数据消息分支结束

  if (!message || message.type !== "HAND_TRACKING_CONTROL") return; // 非控制命令忽略
  if (message.command === "start") { // 启动命令分支
    startTracking().then(sendResponse); // 异步启动并回传结果
    return true; // 告知 Chrome 将异步响应
  } // 启动分支结束
  if (message.command === "attach") { // 附加命令分支（来自后台广播）
    sendResponse(attachTrackingView()); // 同步附加并回传结果
    return; // 处理完成
  } // 附加分支结束
  if (message.command === "stop") { // 停止命令分支
    stopTracking().then(sendResponse); // 异步停止并回传结果
    return true; // 告知 Chrome 将异步响应
  } // 停止分支结束
  if (message.command === "detach") { // 分离命令分支（来自后台广播）
    sendResponse(detachTrackingView()); // 同步分离并回传结果
  } // 分离分支结束
}); // onMessage 监听结束

window.addEventListener("beforeunload", () => { // 页面即将卸载时仅做本页清理
  if (state.dragRafId != null) { // 若动画帧还在运行
    cancelAnimationFrame(state.dragRafId); // 取消动画帧
    state.dragRafId = null; // 清空动画帧 ID
  } // 清理分支结束
}); // beforeunload 监听结束

window.addEventListener("resize", () => { // 视口变化时同步骨架画布尺寸
  resizeSkeletonCanvas(); // 更新画布分辨率
}); // resize 监听结束

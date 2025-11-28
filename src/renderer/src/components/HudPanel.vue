<!-- filepath: e:\desktop\SharkClientVue\shark_client_vue\src\renderer\src\components\HudPanel.vue -->
<script setup lang="ts">
import { ref, computed, onUnmounted, reactive, onMounted, nextTick } from 'vue'
import { registerPanel, unregisterPanel, panels } from '../store/panels'

const props = defineProps({
  title: String,
  team: String as () => 'red' | 'blue' | null,
  initialStyle: {
    type: Object as () => {
      top?: string
      left?: string
      right?: string
      bottom?: string
      width?: string
      height?: string
      minWidth?: string
      minHeight?: string
      maxWidth?: string
      maxHeight?: string
    },
    required: true
  },
  resizable: {
    type: Boolean,
    default: true
  }
})

const isCollapsed = ref(false)
const isPinned = ref(false)
const isTitleBarHidden = ref(false)
const position = reactive({
  top: 'auto',
  left: 'auto',
  right: 'auto',
  bottom: 'auto',
  width: 'auto',
  height: 'auto'
})
const rootEl = ref<HTMLDivElement | null>(null)
const snappedSide = ref<'left' | 'right' | null>(null)

// 尺寸约束
const sizeConstraints = reactive({
  minWidth: 180,
  minHeight: 100,
  maxWidth: 600,
  maxHeight: 500
})

// 磁贴动画状态
const magnetState = reactive({
  active: false,
  targetX: 0,
  targetY: 0,
  showGuide: false,
  guidePosition: 'left' as 'left' | 'right'
})

const dragState = reactive({
  active: false,
  initialPanelPos: { top: 0, left: 0 },
  initialMousePos: { x: 0, y: 0 }
})

// 调整大小状态
const resizeState = reactive({
  active: false,
  direction: '' as '' | 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw',
  initialSize: { width: 0, height: 0 },
  initialPos: { top: 0, left: 0 },
  initialMousePos: { x: 0, y: 0 }
})

const isDraggable = computed(() => !isPinned.value)
const isResizable = computed(() => props.resizable && !isPinned.value && !isCollapsed.value)

const startDrag = (event: MouseEvent): void => {
  if (!isDraggable.value || !rootEl.value) return
  event.preventDefault()
  snappedSide.value = null

  const panelRect = rootEl.value.getBoundingClientRect()
  const parentEl = rootEl.value.offsetParent as HTMLElement | null
  if (!parentEl) return
  const parentRect = parentEl.getBoundingClientRect()

  const initialTop = panelRect.top - parentRect.top
  const initialLeft = panelRect.left - parentRect.left

  // 记录初始状态
  dragState.initialPanelPos = { top: initialTop, left: initialLeft }
  dragState.initialMousePos = { x: event.clientX, y: event.clientY }

  // 修复点：标记拖拽已激活，关闭过渡，禁用选中
  dragState.active = true
  rootEl.value.style.transition = 'none'
  document.body.style.userSelect = 'none'

  position.right = 'auto'
  position.bottom = 'auto'
  position.top = `${initialTop}px`
  position.left = `${initialLeft}px`

  window.addEventListener('mousemove', onDrag)
  window.addEventListener('mouseup', stopDrag)
}

const onDrag = (event: MouseEvent): void => {
  if (!dragState.active || !rootEl.value) return

  const dx = event.clientX - dragState.initialMousePos.x
  const dy = event.clientY - dragState.initialMousePos.y

  const parentEl = rootEl.value.offsetParent as HTMLElement | null
  if (!parentEl) return
  const parentRect = parentEl.getBoundingClientRect()

  const newLeft = dragState.initialPanelPos.left + dx
  const newTop = dragState.initialPanelPos.top + dy

  // --- 碰撞检测 ---
  const currentRect = rootEl.value.getBoundingClientRect()
  const futureRect = {
    left: newLeft,
    top: newTop,
    right: newLeft + currentRect.width,
    bottom: newTop + currentRect.height,
    width: currentRect.width,
    height: currentRect.height
  }

  let collision = false
  for (const otherPanelRef of panels) {
    const otherEl = otherPanelRef.value
    // 跳过自身
    if (otherEl === rootEl.value || !otherEl) continue

    const otherRect = otherEl.getBoundingClientRect()

    // 简单的 AABB 碰撞检测
    if (
      futureRect.left < otherRect.right &&
      futureRect.right > otherRect.left &&
      futureRect.top < otherRect.bottom &&
      futureRect.bottom > otherRect.top
    ) {
      collision = true
      break
    }
  }

  // 如果没有碰撞，则更新位置
  if (!collision) {
    const maxLeft = Math.max(0, parentRect.width - (rootEl.value.offsetWidth || 0))
    const maxTop = Math.max(0, parentRect.height - (rootEl.value.offsetHeight || 0))

    position.left = `${Math.min(Math.max(0, Math.round(newLeft)), Math.round(maxLeft))}px`
    position.top = `${Math.min(Math.max(0, Math.round(newTop)), Math.round(maxTop))}px`

    // --- 磁贴引导线检测 ---
    const SNAP_THRESHOLD = 80 // 吸附阈值（像素）
    const SNAP_MARGIN = 20 // 吸附边距

    const windowWidth = window.innerWidth
    const panelCenterX = newLeft + currentRect.width / 2

    // 检测是否接近左边或右边
    if (panelCenterX < windowWidth / 2) {
      // 靠近左边
      const distanceToSnap = Math.abs(newLeft - SNAP_MARGIN)
      if (distanceToSnap < SNAP_THRESHOLD) {
        magnetState.showGuide = true
        magnetState.guidePosition = 'left'
        magnetState.targetX = SNAP_MARGIN
      } else {
        magnetState.showGuide = false
      }
    } else {
      // 靠近右边
      const targetLeft = windowWidth - currentRect.width - SNAP_MARGIN
      const distanceToSnap = Math.abs(newLeft - targetLeft)
      if (distanceToSnap < SNAP_THRESHOLD) {
        magnetState.showGuide = true
        magnetState.guidePosition = 'right'
        magnetState.targetX = targetLeft
      } else {
        magnetState.showGuide = false
      }
    }
  }
}

const stopDrag = (): void => {
  if (!dragState.active || !rootEl.value) return

  // 隐藏磁贴引导线
  magnetState.showGuide = false

  // 清理工作
  dragState.active = false
  document.body.style.userSelect = ''
  window.removeEventListener('mousemove', onDrag)
  window.removeEventListener('mouseup', stopDrag)

  const currentRect = rootEl.value.getBoundingClientRect()
  const windowWidth = window.innerWidth
  const SNAP_MARGIN = 20

  // 1. 计算潜在的吸附目标位置
  let targetLeft: number
  let targetSide: 'left' | 'right'

  if (currentRect.left + currentRect.width / 2 < windowWidth / 2) {
    targetLeft = SNAP_MARGIN
    targetSide = 'left'
  } else {
    targetLeft = windowWidth - currentRect.width - SNAP_MARGIN
    targetSide = 'right'
  }

  // 2. 检查该目标位置是否会与其他面板碰撞
  const futureSnapRect = {
    left: targetLeft,
    top: currentRect.top, // Y 轴位置在吸附时不变
    right: targetLeft + currentRect.width,
    bottom: currentRect.top + currentRect.height
  }

  let collision = false
  for (const otherPanelRef of panels) {
    const otherEl = otherPanelRef.value
    if (otherEl === rootEl.value || !otherEl) continue // 跳过自身

    const otherRect = otherEl.getBoundingClientRect()
    if (
      futureSnapRect.left < otherRect.right &&
      futureSnapRect.right > otherRect.left &&
      futureSnapRect.top < otherRect.bottom &&
      futureSnapRect.bottom > otherRect.top
    ) {
      collision = true
      break
    }
  }

  // 3. 仅在没有碰撞时才执行吸附（带弹簧动画）
  if (!collision) {
    // 启用弹簧过渡动画
    rootEl.value.style.transition =
      'left 0.4s cubic-bezier(0.34, 1.56, 0.64, 1), top 0.3s cubic-bezier(0.4, 0, 0.2, 1)'

    position.left = `${targetLeft}px`
    position.right = 'auto'
    snappedSide.value = targetSide
    magnetState.active = true

    // 动画结束后恢复默认过渡
    setTimeout(() => {
      if (rootEl.value) {
        rootEl.value.style.transition = ''
        magnetState.active = false
      }
    }, 400)
  } else {
    // 如果吸附位置有碰撞，面板停留在当前位置，但仍根据位置设置倾斜方向
    rootEl.value.style.transition = ''
    // 根据当前位置决定倾斜方向（左半边 -> left，右半边 -> right）
    const panelCenterX = currentRect.left + currentRect.width / 2
    snappedSide.value = panelCenterX < windowWidth / 2 ? 'left' : 'right'
  }
}

// ==================== 双击隐藏/恢复标题栏功能 ====================
/**
 * 处理整个面板的双击事件
 * - 如果标题栏可见，双击标题栏隐藏标题栏
 * - 如果标题栏隐藏，双击面板任意位置恢复标题栏
 */
const handlePanelDoubleClick = (event: MouseEvent): void => {
  // 如果标题栏已隐藏，双击任意位置恢复
  if (isTitleBarHidden.value) {
    isTitleBarHidden.value = false
    event.stopPropagation()
  }
  // 如果标题栏可见，只有双击标题栏才会隐藏（由 handleTitleBarDoubleClick 处理）
}

/**
 * 处理标题栏的双击事件 - 隐藏标题栏
 */
const handleTitleBarDoubleClick = (event: MouseEvent): void => {
  isTitleBarHidden.value = true
  event.stopPropagation() // 阻止冒泡到 handlePanelDoubleClick
}

// ==================== 调整大小功能 ====================
const startResize = (event: MouseEvent, direction: string): void => {
  if (!isResizable.value || !rootEl.value) return
  event.preventDefault()
  event.stopPropagation()

  const panelRect = rootEl.value.getBoundingClientRect()
  const parentEl = rootEl.value.offsetParent as HTMLElement | null
  if (!parentEl) return
  const parentRect = parentEl.getBoundingClientRect()

  resizeState.active = true
  resizeState.direction = direction as typeof resizeState.direction
  resizeState.initialSize = { width: panelRect.width, height: panelRect.height }
  resizeState.initialPos = {
    top: panelRect.top - parentRect.top,
    left: panelRect.left - parentRect.left
  }
  resizeState.initialMousePos = { x: event.clientX, y: event.clientY }

  // 切换到绝对定位
  position.right = 'auto'
  position.bottom = 'auto'
  position.top = `${resizeState.initialPos.top}px`
  position.left = `${resizeState.initialPos.left}px`
  position.width = `${panelRect.width}px`
  position.height = `${panelRect.height}px`

  rootEl.value.style.transition = 'none'
  document.body.style.userSelect = 'none'
  document.body.style.cursor = getCursorForDirection(direction)

  window.addEventListener('mousemove', onResize)
  window.addEventListener('mouseup', stopResize)
}

const getCursorForDirection = (direction: string): string => {
  const cursorMap: Record<string, string> = {
    n: 'ns-resize',
    s: 'ns-resize',
    e: 'ew-resize',
    w: 'ew-resize',
    ne: 'nesw-resize',
    sw: 'nesw-resize',
    nw: 'nwse-resize',
    se: 'nwse-resize'
  }
  return cursorMap[direction] || 'default'
}

const onResize = (event: MouseEvent): void => {
  if (!resizeState.active || !rootEl.value) return

  const dx = event.clientX - resizeState.initialMousePos.x
  const dy = event.clientY - resizeState.initialMousePos.y

  let newWidth = resizeState.initialSize.width
  let newHeight = resizeState.initialSize.height
  let newTop = resizeState.initialPos.top
  let newLeft = resizeState.initialPos.left

  const dir = resizeState.direction

  // 处理宽度变化
  if (dir.includes('e')) {
    newWidth = resizeState.initialSize.width + dx
  } else if (dir.includes('w')) {
    newWidth = resizeState.initialSize.width - dx
    newLeft = resizeState.initialPos.left + dx
  }

  // 处理高度变化
  if (dir.includes('s')) {
    newHeight = resizeState.initialSize.height + dy
  } else if (dir.includes('n')) {
    newHeight = resizeState.initialSize.height - dy
    newTop = resizeState.initialPos.top + dy
  }

  // 应用约束
  newWidth = Math.max(sizeConstraints.minWidth, Math.min(sizeConstraints.maxWidth, newWidth))
  newHeight = Math.max(sizeConstraints.minHeight, Math.min(sizeConstraints.maxHeight, newHeight))

  // 如果向左/上调整且达到最小值，需要修正位置
  if (dir.includes('w')) {
    const actualDx = resizeState.initialSize.width - newWidth
    newLeft = resizeState.initialPos.left + actualDx
  }
  if (dir.includes('n')) {
    const actualDy = resizeState.initialSize.height - newHeight
    newTop = resizeState.initialPos.top + actualDy
  }

  // 边界检查
  newLeft = Math.max(0, newLeft)
  newTop = Math.max(0, newTop)

  position.width = `${newWidth}px`
  position.height = `${newHeight}px`
  position.left = `${newLeft}px`
  position.top = `${newTop}px`
}

const stopResize = (): void => {
  if (!resizeState.active) return

  resizeState.active = false
  resizeState.direction = ''
  document.body.style.userSelect = ''
  document.body.style.cursor = ''

  if (rootEl.value) {
    rootEl.value.style.transition = ''
  }

  window.removeEventListener('mousemove', onResize)
  window.removeEventListener('mouseup', stopResize)
}

onMounted(() => {
  Object.assign(position, props.initialStyle)

  // 解析尺寸约束
  if (props.initialStyle.minWidth) {
    sizeConstraints.minWidth = parseInt(props.initialStyle.minWidth)
  }
  if (props.initialStyle.minHeight) {
    sizeConstraints.minHeight = parseInt(props.initialStyle.minHeight)
  }
  if (props.initialStyle.maxWidth) {
    sizeConstraints.maxWidth = parseInt(props.initialStyle.maxWidth)
  }
  if (props.initialStyle.maxHeight) {
    sizeConstraints.maxHeight = parseInt(props.initialStyle.maxHeight)
  }

  // 延迟到 DOM 完全渲染后，根据实际位置判断倾斜方向
  nextTick(() => {
    // 额外延迟确保 CSS 布局完成（特别是 right 定位的元素）
    setTimeout(() => {
      if (rootEl.value) {
        const rect = rootEl.value.getBoundingClientRect()
        const windowWidth = window.innerWidth
        const panelCenterX = rect.left + rect.width / 2
        snappedSide.value = panelCenterX < windowWidth / 2 ? 'left' : 'right'
      }
    }, 50)
  })

  registerPanel(rootEl)
})

onUnmounted(() => {
  stopDrag()
  stopResize()
  unregisterPanel(rootEl)
})
</script>

<template>
  <div
    ref="rootEl"
    class="hud"
    :class="{
      collapsed: isCollapsed,
      pinned: isPinned,
      'team-red': team === 'red',
      'team-blue': team === 'blue',
      'snapped-left': snappedSide === 'left',
      'snapped-right': snappedSide === 'right',
      dragging: dragState.active,
      'magnet-active': magnetState.active
    }"
    :style="position"
    @dblclick="handlePanelDoubleClick"
  >
    <!-- 磁贴引导线 - 移到外部 -->
    <Teleport to="body">
      <Transition name="guide-fade">
        <div
          v-if="magnetState.showGuide && dragState.active"
          class="magnet-guide"
          :class="magnetState.guidePosition"
        />
      </Transition>
    </Teleport>

    <div
      v-if="!isTitleBarHidden"
      class="hud-header"
      :class="{ draggable: isDraggable }"
      @dblclick="handleTitleBarDoubleClick"
    >
      <div class="hud-title" @mousedown.left="startDrag">{{ title }}</div>
      <div class="header-buttons" @mousedown.stop>
        <button
          class="pin-btn"
          :class="{ active: isPinned }"
          title="固定/取消固定"
          @click="isPinned = !isPinned"
          @mousedown.stop
        >
          <span class="pin-icon"></span>
        </button>
        <button
          class="collapse-btn"
          title="折叠/展开"
          @click="isCollapsed = !isCollapsed"
          @mousedown.stop
        >
          <span class="chevron"></span>
        </button>
      </div>
    </div>

    <div class="hud-body">
      <slot></slot>
    </div>

    <!-- 调整大小手柄 - 仅保留左下和右下角 -->
    <template v-if="isResizable">
      <div class="resize-handle resize-se" @mousedown="startResize($event, 'se')"></div>
      <div class="resize-handle resize-sw" @mousedown="startResize($event, 'sw')"></div>
    </template>
  </div>
</template>

<style scoped>
.hud {
  position: absolute;
  min-width: 180px;
  min-height: 100px;
  border-radius: 12px;
  color: #fff;
  background-color: rgba(25, 28, 38, 0.3);
  backdrop-filter: blur(30px) saturate(1.2);
  border: 1px solid rgba(255, 255, 255, 0.1);
  box-shadow:
    inset 0 1px 1px rgba(255, 255, 255, 0.05),
    0 8px 32px rgba(0, 0, 0, 0.3),
    0 2px 8px rgba(0, 0, 0, 0.2);
  overflow: visible;
  padding: 0;
  z-index: 60;
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  display: flex;
  flex-direction: column;
  font-family: var(--font-tech);
  letter-spacing: 0.3px;
  transform-style: preserve-3d;
}

/* 左侧面板 - 轻微向右倾斜 */
.hud.snapped-left {
  transform: perspective(1200px) rotateY(3deg);
  transform-origin: center center;
}

/* 右侧面板 - 轻微向左倾斜 */
.hud.snapped-right {
  transform: perspective(1200px) rotateY(-3deg);
  transform-origin: center center;
}

/* 拖拽状态 - 恢复正常视角并放大 */
.hud.dragging {
  cursor: grabbing;
  box-shadow:
    inset 0 1px 1px rgba(255, 255, 255, 0.05),
    0 20px 40px rgba(0, 0, 0, 0.3),
    0 0 0 2px rgba(59, 130, 246, 0.3);
  transform: scale(1.02) !important;
  z-index: 100;
}

/* 磁贴吸附动画状态 */
.hud.magnet-active {
  box-shadow:
    inset 0 1px 1px rgba(255, 255, 255, 0.05),
    0 0 30px rgba(59, 130, 246, 0.4),
    0 0 0 2px rgba(59, 130, 246, 0.5);
}

/* 磁贴引导线 - 移到非scoped样式 */

/* 引导线过渡动画 - 保留在scoped内但也需要全局版本 */

.hud.collapsed {
  height: 48px !important;
  max-height: 48px !important;
  min-height: 48px !important;
  overflow: hidden;
}

.hud.collapsed .hud-body {
  display: none;
}

.hud-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  height: 48px;
  min-height: 48px;
  flex-shrink: 0;
  padding: 0 16px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
}
.hud.collapsed .hud-header {
  border-bottom-color: transparent;
}
.hud-title {
  font-size: 17px;
  font-weight: 600;
  user-select: none;
  flex-grow: 1;
  height: 100%;
  display: flex;
  align-items: center;
  font-family: var(--font-tech-cn);
  letter-spacing: 2px;
}
.hud-header.draggable {
  cursor: default;
}
.hud-header.draggable .hud-title {
  cursor: grab;
}
.hud-header.draggable .hud-title:active {
  cursor: grabbing;
}
.hud-body {
  padding: 16px;
  overflow-y: auto;
  overflow-x: hidden;
  /* 动态高度由父容器控制 */
  flex: 1;
  /* 滚动性能优化 */
  overscroll-behavior-y: auto;
  -webkit-overflow-scrolling: touch;
  will-change: scroll-position;
  scroll-behavior: smooth;
  /* 滚动条样式 */
  scrollbar-width: thin;
  scrollbar-color: rgba(255, 255, 255, 0.15) transparent;
  border-radius: 0 0 12px 12px;
  background: rgba(0, 0, 0, 0.1);
}

.hud-body::-webkit-scrollbar {
  width: 4px;
}

.hud-body::-webkit-scrollbar-track {
  background: transparent;
}

.hud-body::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.15);
  border-radius: 2px;
}

.hud-body::-webkit-scrollbar-thumb:hover {
  background: rgba(255, 255, 255, 0.25);
}
.header-buttons {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
.pin-btn,
.collapse-btn {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: none;
  background: rgba(255, 255, 255, 0.05);
  color: #fff;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background-color 0.2s;
}
.pin-btn:hover,
.collapse-btn:hover {
  background: rgba(255, 255, 255, 0.1);
}
.pin-icon {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background-color: rgba(255, 255, 255, 0.4);
  transition: all 0.2s;
}
.pin-btn.active .pin-icon {
  background-color: #60a5fa;
  box-shadow: 0 0 8px #60a5fa;
}
.chevron {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-style: solid;
  border-color: currentColor;
  border-width: 0 2px 2px 0;
  transform: rotate(45deg);
  transition: transform 0.4s cubic-bezier(0.4, 0, 0.2, 1);
}
.hud.collapsed .chevron {
  transform: rotate(-135deg);
}
.hud .hud-title {
  color: #ff9fb0;
}
.hud.team-red .hud-title {
  color: #ff7a7a;
}
.hud.team-blue .hud-title {
  color: #80b8ff;
}

/* 调整大小手柄 */
.resize-handle {
  position: absolute;
  z-index: 10;
}

/* 角落手柄 - 仅保留左下和右下 */
.resize-se {
  bottom: 0;
  right: 0;
  width: 12px;
  height: 12px;
  cursor: nwse-resize;
}

.resize-sw {
  bottom: 0;
  left: 0;
  width: 12px;
  height: 12px;
  cursor: nesw-resize;
}

/* 右下角视觉指示器 */
.resize-se::after {
  content: '';
  position: absolute;
  bottom: 4px;
  right: 4px;
  width: 8px;
  height: 8px;
  border-right: 2px solid rgba(255, 255, 255, 0.2);
  border-bottom: 2px solid rgba(255, 255, 255, 0.2);
  border-radius: 0 0 2px 0;
  transition: border-color 0.2s;
}

/* 左下角视觉指示器 */
.resize-sw::after {
  content: '';
  position: absolute;
  bottom: 4px;
  left: 4px;
  width: 8px;
  height: 8px;
  border-left: 2px solid rgba(255, 255, 255, 0.2);
  border-bottom: 2px solid rgba(255, 255, 255, 0.2);
  border-radius: 0 0 0 2px;
  transition: border-color 0.2s;
}

.hud:hover .resize-se::after,
.hud:hover .resize-sw::after {
  border-color: rgba(255, 255, 255, 0.4);
}

/* 折叠时隐藏调整大小手柄 */
.hud.collapsed .resize-handle {
  display: none;
}
</style>

<!-- 全局样式 - 用于 Teleport 到 body 的磁贴引导线 -->
<style>
.magnet-guide {
  position: fixed;
  top: 0;
  bottom: 0;
  width: 3px;
  background: linear-gradient(
    180deg,
    transparent 0%,
    rgba(59, 130, 246, 0.8) 20%,
    rgba(59, 130, 246, 0.8) 80%,
    transparent 100%
  );
  box-shadow:
    0 0 10px rgba(59, 130, 246, 0.6),
    0 0 20px rgba(59, 130, 246, 0.4);
  z-index: 9999;
  pointer-events: none;
}

.magnet-guide.left {
  left: 20px;
}

.magnet-guide.right {
  right: 20px;
  left: auto;
}

/* 引导线过渡动画 */
.guide-fade-enter-active,
.guide-fade-leave-active {
  transition: opacity 0.2s ease;
}

.guide-fade-enter-from,
.guide-fade-leave-to {
  opacity: 0;
}
</style>

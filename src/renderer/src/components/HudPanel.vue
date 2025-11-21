<!-- filepath: e:\desktop\SharkClientVue\shark_client_vue\src\renderer\src\components\HudPanel.vue -->
<script setup lang="ts">
import { ref, computed, onUnmounted, reactive, onMounted } from 'vue'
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
    },
    required: true
  }
})

const isCollapsed = ref(false)
const isPinned = ref(false)
const position = reactive({
  top: 'auto',
  left: 'auto',
  right: 'auto',
  bottom: 'auto',
  width: 'auto'
})
const rootEl = ref<HTMLDivElement | null>(null)
const snappedSide = ref<'left' | 'right' | null>(null)

const dragState = reactive({
  active: false,
  initialPanelPos: { top: 0, left: 0 },
  initialMousePos: { x: 0, y: 0 }
})

const isDraggable = computed(() => !isPinned.value)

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
  }
}

const stopDrag = (): void => {
  if (!dragState.active || !rootEl.value) return

  // 清理工作
  dragState.active = false
  rootEl.value.style.transition = ''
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

  // 3. 仅在没有碰撞时才执行吸附
  if (!collision) {
    position.left = `${targetLeft}px`
    position.right = 'auto'
    snappedSide.value = targetSide
  } else {
    // 如果吸附位置有碰撞，则不执行任何操作，面板停留在当前位置
    snappedSide.value = null // 清除吸附状态
  }
}

onMounted(() => {
  Object.assign(position, props.initialStyle)
  if (props.initialStyle.left) {
    snappedSide.value = 'left'
  } else if (props.initialStyle.right) {
    snappedSide.value = 'right'
  }
  registerPanel(rootEl)
})

onUnmounted(() => {
  stopDrag()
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
      'snapped-right': snappedSide === 'right'
    }"
    :style="position"
  >
    <div class="hud-header" :class="{ draggable: isDraggable }" @mousedown.left="startDrag">
      <div class="hud-title">{{ title }}</div>
      <div class="header-buttons">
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
  </div>
</template>

<style scoped>
.hud {
  position: absolute;
  min-width: 220px;
  border-radius: 12px;
  color: #fff;
  background-color: rgba(25, 28, 38, 0.3);
  backdrop-filter: blur(30px) saturate(1.2);
  border: 1px solid rgba(255, 255, 255, 0.1);
  box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.05);
  overflow: hidden;
  padding: 0;
  z-index: 60;
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.hud.collapsed {
  max-height: 48px;
}
.hud-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  height: 48px;
  padding: 0 16px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
}
.hud.collapsed .hud-header {
  border-bottom-color: transparent;
}
.hud-title {
  font-size: 16px;
  font-weight: 600;
  user-select: none;
  flex-grow: 1;
  height: 100%;
  display: flex;
  align-items: center;
}
.hud-title.draggable {
  cursor: grab;
}
.hud-title.draggable:active {
  cursor: grabbing;
}
.hud-body {
  padding: 16px;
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
</style>

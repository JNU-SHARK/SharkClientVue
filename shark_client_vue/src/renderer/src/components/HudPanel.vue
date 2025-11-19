<!-- filepath: e:\desktop\SharkClientVue\shark_client_vue\src\renderer\src\components\HudPanel.vue -->
<script setup lang="ts">
import { ref, computed, onUnmounted } from 'vue'

const props = defineProps({
  title: String,
  team: String as () => 'red' | 'blue' | null,
  locked: Boolean
})

const isCollapsed = ref(false)
const position = ref({ x: 0, y: 0 })

const dragState = ref({
  active: false,
  initialHudPos: { x: 0, y: 0 },
  initialMousePos: { x: 0, y: 0 }
})

const isDraggable = computed(() => !props.locked)

const startDrag = (event: MouseEvent) => {
  if (!isDraggable.value) return
  event.preventDefault()
  dragState.value = {
    active: true,
    initialHudPos: { ...position.value },
    initialMousePos: { x: event.clientX, y: event.clientY }
  }
  window.addEventListener('mousemove', onDrag)
  window.addEventListener('mouseup', stopDrag)
}

const onDrag = (event: MouseEvent) => {
  if (!dragState.value.active) return
  const dx = event.clientX - dragState.value.initialMousePos.x
  const dy = event.clientY - dragState.value.initialMousePos.y
  position.value = {
    x: dragState.value.initialHudPos.x + dx,
    y: dragState.value.initialHudPos.y + dy
  }
}

const stopDrag = () => {
  if (!dragState.value.active) return
  dragState.value.active = false
  window.removeEventListener('mousemove', onDrag)
  window.removeEventListener('mouseup', stopDrag)
}

onUnmounted(stopDrag)
</script>

<template>
  <div
    class="hud"
    :class="{
      collapsed: isCollapsed,
      'team-red': team === 'red',
      'team-blue': team === 'blue'
    }"
    :style="{ transform: `translate(${position.x}px, ${position.y}px)` }"
  >
    <div class="hud-header" :class="{ draggable: isDraggable }" @mousedown.left="startDrag">
      <div class="hud-title">{{ title }}</div>
      <button @click="isCollapsed = !isCollapsed" class="collapse-btn" title="折叠/展开">
        <svg viewBox="0 0 24 24"><path d="M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6 1.41-1.41z"></path></svg>
      </button>
    </div>
    <div class="hud-body">
      <slot></slot>
    </div>
  </div>
</template>

<style scoped>
/* HUD 公共样式 */
.hud {
  width: 100%;
  min-width: 260px;
  border-radius: 12px;
  color: #fff;
  backdrop-filter: blur(26px) saturate(1.1);
  background: linear-gradient(180deg, rgba(18, 18, 20, 0.22), rgba(12, 12, 14, 0.18));
  border: 1px solid rgba(255, 255, 255, 0.06);
  box-shadow: 0 8px 30px rgba(0, 0, 0, 0.6), inset 0 1px 0 rgba(255, 255, 255, 0.02);
  overflow: hidden;
  transition: max-height 0.4s cubic-bezier(0.4, 0, 0.2, 1);
  max-height: 200px; /* 默认展开高度 */
  padding: 14px 18px;
}
.hud.collapsed {
  max-height: 48px;
  padding-top: 0;
  padding-bottom: 0;
}

/* 标题栏 */
.hud-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  height: 48px;
}
.hud-header.draggable {
  cursor: grab;
}
.hud-header.draggable:active {
  cursor: grabbing;
}
.hud-title {
  font-size: 16px;
  font-weight: 600;
  user-select: none;
}

/* 内容区 */
.hud-body {
  padding-top: 8px;
  border-top: 1px solid rgba(255, 255, 255, 0.04);
  transition: opacity 0.2s ease-out;
}
.hud.collapsed .hud-body {
  opacity: 0;
  pointer-events: none;
}

/* 折叠按钮 */
.collapse-btn {
  width: 28px;
  height: 28px;
  border: none;
  background: rgba(255, 255, 255, 0.05);
  color: #fff;
  border-radius: 50%;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background-color 0.2s;
}
.collapse-btn:hover {
  background: rgba(255, 255, 255, 0.1);
}
.collapse-btn svg {
  width: 20px;
  height: 20px;
  fill: currentColor;
  transition: transform 0.4s cubic-bezier(0.4, 0, 0.2, 1);
}
.hud.collapsed .collapse-btn svg {
  transform: rotate(-180deg);
}

/* 队伍颜色 */
.hud .hud-title { color: #ff9fb0; } /* 默认颜色 */
.hud.team-red .hud-title { color: #ff7a7a; }
.hud.team-blue .hud-title { color: #80b8ff; }
</style>
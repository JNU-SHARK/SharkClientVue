<script setup lang="ts">
/**
 * RoboControl - 机器人操控组件
 * 负责捕获鼠标移动和点击操作，发送给 RemoteControl
 * 按住 Backspace 退出捕获模式
 */
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'

const props = defineProps<{
  /** 是否启用捕获（外部控制，如菜单打开时禁用） */
  enabled: boolean
  /** HUD 编辑模式 */
  hudEditMode: boolean
}>()

const emit = defineEmits<{
  (e: 'mouse-move', data: { deltaX: number; deltaY: number }): void
  (e: 'mouse-click', button: 'left' | 'right'): void
  (e: 'capture-change', captured: boolean): void
}>()

// 是否处于捕获状态
const isCaptured = ref(false)
// Backspace 是否按下
const isBackspaceHeld = ref(false)

// 实际是否应该捕获（考虑外部控制和 Backspace）
const shouldCapture = computed(() => {
  return props.enabled && !props.hudEditMode && !isBackspaceHeld.value
})

// 处理鼠标移动
function handleMouseMove(event: MouseEvent): void {
  if (!isCaptured.value) return

  emit('mouse-move', {
    deltaX: event.movementX,
    deltaY: event.movementY
  })
}

// 处理鼠标点击
function handleMouseDown(event: MouseEvent): void {
  if (!isCaptured.value) return

  if (event.button === 0) {
    emit('mouse-click', 'left')
  } else if (event.button === 2) {
    emit('mouse-click', 'right')
  }
}

// 处理键盘按下
function handleKeyDown(event: KeyboardEvent): void {
  if (event.key === 'Backspace') {
    isBackspaceHeld.value = true
    exitCapture()
  }
}

// 处理键盘释放
function handleKeyUp(event: KeyboardEvent): void {
  if (event.key === 'Backspace') {
    isBackspaceHeld.value = false
    // 如果外部条件允许，尝试重新捕获
    if (shouldCapture.value) {
      enterCapture()
    }
  }
}

// 进入捕获模式
async function enterCapture(): Promise<void> {
  if (isCaptured.value) return

  try {
    // 请求指针锁定
    await document.body.requestPointerLock()
    isCaptured.value = true
    emit('capture-change', true)
    console.log('[RoboControl] 进入捕获模式')
  } catch (error) {
    console.error('[RoboControl] 进入捕获模式失败:', error)
  }
}

// 退出捕获模式
function exitCapture(): void {
  if (!isCaptured.value) return

  document.exitPointerLock()
  isCaptured.value = false
  emit('capture-change', false)
  console.log('[RoboControl] 退出捕获模式')
}

// 监听指针锁定变化
function handlePointerLockChange(): void {
  const isLocked = document.pointerLockElement === document.body
  if (!isLocked && isCaptured.value) {
    isCaptured.value = false
    emit('capture-change', false)
    console.log('[RoboControl] 指针锁定被释放')
  }
}

// 监听 enabled 变化
watch(
  () => props.enabled,
  (newEnabled) => {
    if (!newEnabled) {
      exitCapture()
    } else if (shouldCapture.value && !isCaptured.value) {
      // 延迟一下再进入捕获，避免菜单关闭动画冲突
      setTimeout(() => {
        if (shouldCapture.value) {
          enterCapture()
        }
      }, 100)
    }
  }
)

// 监听 hudEditMode 变化
watch(
  () => props.hudEditMode,
  (isEditing) => {
    if (isEditing) {
      exitCapture()
    } else if (shouldCapture.value && !isCaptured.value) {
      setTimeout(() => {
        if (shouldCapture.value) {
          enterCapture()
        }
      }, 100)
    }
  }
)

onMounted(() => {
  // 绑定事件监听
  document.addEventListener('mousemove', handleMouseMove)
  document.addEventListener('mousedown', handleMouseDown)
  document.addEventListener('keydown', handleKeyDown)
  document.addEventListener('keyup', handleKeyUp)
  document.addEventListener('pointerlockchange', handlePointerLockChange)

  // 如果条件允许，自动进入捕获模式
  if (shouldCapture.value) {
    // 延迟进入，等待页面完全加载
    setTimeout(() => {
      if (shouldCapture.value) {
        enterCapture()
      }
    }, 500)
  }
})

onUnmounted(() => {
  // 清理事件监听
  document.removeEventListener('mousemove', handleMouseMove)
  document.removeEventListener('mousedown', handleMouseDown)
  document.removeEventListener('keydown', handleKeyDown)
  document.removeEventListener('keyup', handleKeyUp)
  document.removeEventListener('pointerlockchange', handlePointerLockChange)

  // 确保退出捕获
  exitCapture()
})

// 暴露方法供外部调用
defineExpose({
  enterCapture,
  exitCapture,
  isCaptured
})
</script>

<template>
  <!-- 捕获状态指示器 -->
  <Transition name="fade">
    <div v-if="isCaptured" class="capture-indicator">
      <div class="capture-badge">
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
        >
          <circle cx="12" cy="12" r="10"></circle>
          <circle cx="12" cy="12" r="3"></circle>
        </svg>
        <span>操控模式</span>
        <span class="hint">按住 <kbd>Backspace</kbd> 退出</span>
      </div>
    </div>
  </Transition>

  <!-- 退出捕获提示（按住 Backspace 时显示） -->
  <Transition name="fade">
    <div v-if="isBackspaceHeld && !isCaptured" class="exit-hint">
      <span>已退出操控模式，松开 <kbd>Backspace</kbd> 恢复</span>
    </div>
  </Transition>
</template>

<style scoped>
.capture-indicator {
  position: fixed;
  top: 16px;
  left: 16px;
  z-index: 1000;
  pointer-events: none;
}

.capture-badge {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  background: rgba(34, 197, 94, 0.9);
  color: white;
  font-size: 13px;
  font-weight: 500;
  border-radius: 20px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
  white-space: nowrap;
}

.capture-badge svg {
  opacity: 0.9;
}

.capture-badge .hint {
  opacity: 0.7;
  font-size: 11px;
  margin-left: 6px;
  padding-left: 10px;
  border-left: 1px solid rgba(255, 255, 255, 0.3);
}

.capture-badge kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  margin: 0 2px;
  background: rgba(255, 255, 255, 0.2);
  border: 1px solid rgba(255, 255, 255, 0.3);
  border-radius: 3px;
  font-family: inherit;
  font-size: 10px;
  font-weight: 600;
}

.exit-hint {
  position: fixed;
  top: 16px;
  left: 16px;
  z-index: 1000;
  padding: 8px 16px;
  background: rgba(251, 191, 36, 0.9);
  color: #000;
  font-size: 13px;
  font-weight: 500;
  border-radius: 20px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
  pointer-events: none;
}

.exit-hint kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  margin: 0 2px;
  background: rgba(0, 0, 0, 0.1);
  border: 1px solid rgba(0, 0, 0, 0.2);
  border-radius: 3px;
  font-family: inherit;
  font-size: 10px;
  font-weight: 600;
}

/* 过渡动画 */
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>

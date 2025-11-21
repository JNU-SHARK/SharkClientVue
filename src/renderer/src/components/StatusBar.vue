<script setup lang="ts">
import { reactive, watch, computed } from 'vue'

type RobotStatus = Partial<{
  aimAssist: boolean
  gyro: boolean
  deployed: boolean
  noAmmo: boolean
  overcharge: number // <--- 修改：超电现在是数值
}>

const props = defineProps({
  // 从外部接收状态
  robotStatus: {
    type: Object as () => RobotStatus,
    default: () => ({})
  }
})

// 状态标签定义
const STATUS_LABELS: Record<string, string> = {
  aimAssist: '自瞄',
  gyro: '小陀螺',
  deployed: '部署',
  noAmmo: '无弹',
  overcharge: '超电'
}

const defaultStatus = {
  aimAssist: false,
  gyro: false,
  deployed: false,
  noAmmo: false,
  overcharge: 0 // <--- 修改：默认值为 0
}

// 内部响应式状态，合并默认值和传入的 props
const localStatus = reactive({ ...defaultStatus, ...props.robotStatus })

// 监听外部 props 变化，同步到内部状态
watch(
  () => props.robotStatus,
  (newStatus) => {
    Object.assign(localStatus, { ...defaultStatus, ...newStatus })
  },
  { deep: true, immediate: true }
)

const MAX_CAPACITOR_ENERGY = 2000

// 计算超电能量条的宽度百分比
const capacitorWidth = computed(() => {
  const energy = Math.max(0, Math.min(localStatus.overcharge || 0, MAX_CAPACITOR_ENERGY))
  return (energy / MAX_CAPACITOR_ENERGY) * 100
})
</script>

<template>
  <div class="status-bar-container">
    <div class="status-bar">
      <div v-for="(label, key) in STATUS_LABELS" :key="key" class="status-item">
        <!-- 常规 LED 指示灯 -->
        <template v-if="key !== 'overcharge'">
          <div class="led" :class="{ on: localStatus[key] }"></div>
          <div class="status-name">{{ label }}</div>
        </template>
        <!-- 超电能量条 -->
        <template v-else>
          <div class="capacitor-bar">
            <div class="capacitor-fill" :style="{ width: `${capacitorWidth}%` }"></div>
          </div>
          <div class="status-name">{{ label }} ({{ localStatus.overcharge }}J)</div>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.status-bar-container {
  position: fixed;
  top: 10px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 100;
  pointer-events: none; /* 允许鼠标穿透容器 */
}

.status-bar {
  display: flex;
  gap: 16px;
  padding: 8px 16px;
  align-items: center;
  background-color: rgba(25, 28, 38, 0.3);
  backdrop-filter: blur(30px) saturate(1.2);
  border: 1px solid rgba(255, 255, 255, 0.1);
  box-shadow:
    inset 0 1px 1px rgba(255, 255, 255, 0.05),
    0 4px 12px rgba(0, 0, 0, 0.2);
  border-radius: 12px;
  pointer-events: auto; /* 恢复状态栏本身的鼠标事件 */
}

.status-item {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  color: rgba(235, 245, 255, 0.9);
  white-space: nowrap;
}

.led {
  width: 16px;
  height: 12px;
  background: rgba(255, 255, 255, 0.08);
  transform: skewX(-25deg);
  border-radius: 2px;
  box-shadow: none;
  transition: all 0.2s ease-in-out;
}

.led.on {
  background: linear-gradient(90deg, #34d399, #10b981);
  box-shadow: 0 0 10px rgba(16, 185, 129, 0.7);
}

.status-name {
  font-size: 13px;
  font-weight: 500;
  opacity: 0.95;
}

/* 新增：超电能量条样式 */
.capacitor-bar {
  width: 100px; /* 拉长后的宽度 */
  height: 12px;
  background-color: rgba(255, 255, 255, 0.08);
  border-radius: 2px;
  transform: skewX(-25deg);
  overflow: hidden;
  position: relative;
  border: 1px solid rgba(255, 255, 255, 0.1);
}

.capacitor-fill {
  position: absolute;
  top: 0;
  left: 0;
  height: 100%;
  background: linear-gradient(90deg, #f59e0b, #fbbf24);
  box-shadow: 0 0 12px rgba(245, 158, 11, 0.8);
  transition: width 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}
</style>

<script setup lang="ts">
import { reactive, watch, computed, ref } from 'vue'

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
  },
  // 是否显示剩余时间
  showRemainingTime: {
    type: Boolean,
    default: false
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

// 剩余时间相关
const MAX_TIME = 10 * 60 // 10分钟，单位秒
const remainingTime = ref(MAX_TIME)
let timer: number | null = null

// 比赛状态
type MatchStatus = 'waiting' | 'technical_pause' | 'paused' | 'running'
const matchStatus = ref<MatchStatus>('waiting')

// 比分状态
const score = ref({ red: 0, blue: 0 })

// 状态显示配置
const statusConfig = {
  waiting: {
    text: '等待开始',
    color: '#60a5fa',
    glowColor: '59, 130, 246'
  },
  technical_pause: {
    text: '技术暂停',
    color: '#f59e0b',
    glowColor: '245, 158, 11'
  },
  paused: {
    text: '比赛暂停',
    color: '#ef4444',
    glowColor: '239, 68, 68'
  },
  running: {
    text: null, // 显示时间
    color: '#10b981',
    glowColor: '16, 185, 129'
  }
}

// 当前状态配置
const currentStatusConfig = computed(() => statusConfig[matchStatus.value])

// 显示文本
const displayText = computed(() => {
  if (matchStatus.value === 'running') {
    return formattedTime.value
  }
  return currentStatusConfig.value.text
})

// 格式化剩余时间为 MM:SS
const formattedTime = computed(() => {
  const minutes = Math.floor(remainingTime.value / 60)
  const seconds = remainingTime.value % 60
  return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`
})

// 启动倒计时
function startCountdown(): void {
  if (timer || matchStatus.value !== 'running') return
  
  timer = window.setInterval(() => {
    if (remainingTime.value > 0) {
      remainingTime.value--
    } else {
      stopCountdown()
      matchStatus.value = 'waiting' // 时间到后回到等待状态
    }
  }, 1000)
}

// 停止倒计时
function stopCountdown(): void {
  if (timer) {
    clearInterval(timer)
    timer = null
  }
}

// 切换比赛状态
function setMatchStatus(status: MatchStatus): void {
  const oldStatus = matchStatus.value
  matchStatus.value = status
  
  if (status === 'running' && oldStatus !== 'running') {
    startCountdown()
  } else if (status !== 'running' && oldStatus === 'running') {
    stopCountdown()
  }
  
  // 重置时间（如果需要）
  if (status === 'waiting') {
    remainingTime.value = MAX_TIME
  }
}

// 修改比分
function updateScore(team: 'red' | 'blue', increment: number): void {
  if (team === 'red') {
    score.value.red = Math.max(0, score.value.red + increment)
  } else {
    score.value.blue = Math.max(0, score.value.blue + increment)
  }
}

// 重置比分
function resetScore(): void {
  score.value = { red: 0, blue: 0 }
}

// 监听主进程状态变化
if (window.api?.onMatchStatusChanged) {
  window.api.onMatchStatusChanged((status: MatchStatus) => {
    console.log('[StatusBar] 比赛状态变化:', status)
    setMatchStatus(status)
  })
}

// 暴露方法给父组件
defineExpose({
  setMatchStatus,
  updateScore,
  resetScore
})
</script>

<template>
  <div class="status-bar-container">
    <div class="status-bar">
      <!-- 最左侧比分显示 -->
      <div class="score-display">
        <span class="score-red">{{ score.red }}</span>
        <span class="score-separator">-</span>
        <span class="score-blue">{{ score.blue }}</span>
      </div>

      <!-- 中间状态项 -->
      <div class="status-items-left">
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

      <!-- 居中剩余时间 -->
      <div v-if="showRemainingTime" class="remaining-time">
        <div 
          class="time-display" 
          :class="{ 'time-display-large': matchStatus === 'running' }"
          :style="{ 
            color: currentStatusConfig.color
          }"
        >
          {{ displayText }}
        </div>
      </div>

      <!-- 右侧可以添加其他内容，如果需要 -->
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
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding: 8px 16px;
  background-color: rgba(25, 28, 38, 0.3);
  backdrop-filter: blur(30px) saturate(1.2);
  border: 1px solid rgba(255, 255, 255, 0.1);
  box-shadow:
    inset 0 1px 1px rgba(255, 255, 255, 0.05),
    0 4px 12px rgba(0, 0, 0, 0.2);
  border-radius: 12px;
  pointer-events: auto; /* 恢复状态栏本身的鼠标事件 */
}

.score-display {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 16px;
  font-weight: 600;
  white-space: nowrap;
}

.score-red {
  color: #ef4444;
}

.score-blue {
  color: #3b82f6;
}

.score-separator {
  color: rgba(255, 255, 255, 0.7);
  font-weight: 500;
}

.status-items-left {
  display: flex;
  gap: 16px;
  flex: 1;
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

/* 剩余时间样式 */
.remaining-time {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 100px;
}

.time-display {
  font-size: 16px;
  font-weight: 600;
  opacity: 0.95;
  animation: timeGlow 2s ease-in-out infinite alternate;
}

.time-display-large {
  font-size: 22px;
  font-weight: 700;
}

@keyframes timeGlow {
  from {
    filter: brightness(1);
  }
  to {
    filter: brightness(1.2);
  }
}
</style>

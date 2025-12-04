<template>
  <Teleport to="body">
    <!-- 复活面板 - 独立显示在中间 -->
    <Transition name="respawn-fade">
      <div v-if="showRespawnPanel" class="respawn-panel-overlay">
        <div class="respawn-panel">
          <div class="respawn-header">
            <span class="respawn-title">机器人阵亡</span>
          </div>

          <!-- 复活进度条 -->
          <div class="respawn-progress-section">
            <div class="respawn-progress-label">
              复活倒计时: {{ formatRespawnTime(respawnProgress.current) }} / {{ formatRespawnTime(respawnProgress.total) }}
            </div>
            <div class="respawn-progress-bar">
              <div
                class="respawn-progress-fill"
                :style="{ width: respawnProgressPercent + '%' }"
              ></div>
            </div>
            <div class="respawn-countdown">
              {{ canConfirmRespawn ? '可以复活！' : `还需 ${Math.ceil(respawnProgress.total - respawnProgress.current)} 秒` }}
            </div>
          </div>

          <!-- 复活按钮组 -->
          <div class="respawn-buttons">
            <div class="respawn-buttons-row">
              <button
                class="respawn-btn free-btn"
                :class="{ disabled: !respawnStatus.canFreeRespawn }"
                :disabled="!respawnStatus.canFreeRespawn"
                @click="handleFreeRespawn"
              >
                <span class="btn-icon">🆓</span>
                <span class="btn-text">免费复活</span>
              </button>
              <button
                class="respawn-btn pay-btn"
                :class="{ disabled: !respawnStatus.canPayForRespawn }"
                :disabled="!respawnStatus.canPayForRespawn"
                @click="handlePayRespawn"
              >
                <span class="btn-icon">💰</span>
                <span class="btn-text">
                  花费复活
                  <span v-if="respawnStatus.canPayForRespawn" class="gold-cost">
                    ({{ respawnStatus.goldCostForRespawn }} 金币)
                  </span>
                </span>
              </button>
            </div>
            <button
              class="respawn-btn confirm-btn"
              :class="{ disabled: !canConfirmRespawn }"
              :disabled="!canConfirmRespawn"
              @click="handleConfirmRespawn"
            >
              <span class="btn-icon">⚡</span>
              <span class="btn-text">{{ canConfirmRespawn ? '立即复活' : '等待读条完成...' }}</span>
            </button>
          </div>
        </div>
      </div>
    </Transition>

    <!-- 普通消息通知 -->
    <TransitionGroup name="message-slide" tag="div" class="message-container">
      <div
        v-for="message in visibleMessages"
        :key="message.id"
        class="message-window"
        :class="[`level-${message.level}`, { 'has-sub-text': message.subText }]"
        :style="{ top: `${message.top}px` }"
      >
        <div class="message-content">
          <div class="message-icon">
            <span v-if="message.level === 'info'">ℹ</span>
            <span v-else-if="message.level === 'warning'">⚠</span>
            <span v-else-if="message.level === 'danger'">✕</span>
          </div>
          <div class="message-body">
            <div class="message-title">{{ message.title }}</div>

            <!-- 倒计时类型显示 -->
            <template v-if="message.specialType === 'gameStageCountdown'">
              <div class="countdown-display">{{ formatCountdown(message.countdown ?? 0) }}</div>
              <div class="message-sub-text">{{ message.subText }}</div>
            </template>

            <!-- 进度条类型显示 -->
            <template v-else-if="message.specialType === 'gameStageProgress'">
              <div class="progress-bar-container">
                <div
                  class="progress-bar-fill"
                  :style="{ width: `${message.progress ?? 0}%` }"
                ></div>
              </div>
              <div class="message-text">{{ message.text }}</div>
            </template>

            <!-- 普通类型显示 -->
            <template v-else>
              <div class="message-text">{{ message.text }}</div>
            </template>
          </div>
          <button
            v-if="message.duration > 0"
            class="message-close"
            @click="dismissMessage(message.id)"
          >
            ×
          </button>
        </div>
        <div
          v-if="message.duration > 0"
          class="message-progress"
          :style="{ animationDuration: `${message.duration}ms` }"
        ></div>
      </div>
    </TransitionGroup>
  </Teleport>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, reactive, watch } from 'vue'
import { useMqttDataStore } from '../store/modules/mqtt_data'

// ==================== 类型定义 ====================
type MessageLevel = 'info' | 'warning' | 'danger'
type SpecialType = 'gameStage' | 'gameStageCountdown' | 'gameStageProgress' | undefined

interface MessageConfig {
  id: string
  mqttPath: string
  trigger: 'changed' | 'equals' | 'greater' | 'less' | 'not_equals'
  triggerValue?: unknown
  previousValue?: unknown
  level: MessageLevel
  title: string
  messageTemplate: string
  subText?: string
  duration: number
  cooldown?: number
  stageNameMap?: Record<number, string>
  specialType?: SpecialType
  countdownPath?: string
  progressPath?: string
  totalTime?: number
}

interface ActiveMessage {
  id: string
  configId: string
  level: MessageLevel
  title: string
  text: string
  subText?: string
  duration: number
  top: number
  createdAt: number
  specialType?: SpecialType
  countdown?: number
  progress?: number
  countdownPath?: string
  progressPath?: string
  totalTime?: number
}

interface MessageYamlConfig {
  messages: MessageConfig[]
  display: {
    maxMessages: number
    messageGap: number
    topOffset: number
    messageWidth: number
    animationDuration: number
  }
}

// ==================== Store ====================
const mqttStore = useMqttDataStore()

// ==================== 复活状态 ====================
const respawnStatus = reactive({
  isPendingRespawn: false,
  totalRespawnProgress: 100,
  currentRespawnProgress: 0,
  canFreeRespawn: true,
  goldCostForRespawn: 50,
  canPayForRespawn: true
})

// 记录是否曾经阵亡（用于保持面板显示直到服务器确认）
const wasDeadOnce = ref(false)

// 获取当前机器人是否阵亡
const isCurrentRobotDead = computed(() => {
  const robotId = mqttStore.currentRobotId
  if (robotId > 100) {
    const robot = mqttStore.blueRobots.get(robotId)
    return robot?.isAlive === false
  } else {
    const robot = mqttStore.redRobots.get(robotId)
    return robot?.isAlive === false
  }
})

// 监听阵亡状态变化
watch(isCurrentRobotDead, (isDead, wasDead) => {
  if (isDead && !wasDead) {
    // 机器人刚阵亡，标记曾经阵亡
    wasDeadOnce.value = true
  } else if (!isDead && wasDead) {
    // 机器人刚复活，重置标记
    wasDeadOnce.value = false
  }
}, { immediate: true })

// 检查是否在比赛中 (FIGHTING 阶段)
const isInMatch = computed(() => {
  // CurrentStage.FIGHTING = 4
  return mqttStore.gameStatus.currentStage === 4
})

// 显示复活面板: 仅在比赛中阵亡才显示，直到 isPendingRespawn=false 且机器人存活
const showRespawnPanel = computed(() => {
  // 必须在比赛中才显示复活面板
  if (!isInMatch.value) {
    return false
  }
  
  // 如果有 MQTT RespawnStatus 且 isPendingRespawn=true，显示面板
  if (respawnStatus.isPendingRespawn) {
    return true
  }
  
  // 如果曾经阵亡且机器人仍然阵亡，保持面板显示
  if (wasDeadOnce.value && isCurrentRobotDead.value) {
    return true
  }
  
  return false
})

const respawnProgress = computed(() => ({
  current: respawnStatus.currentRespawnProgress,
  total: respawnStatus.totalRespawnProgress
}))

const respawnProgressPercent = computed(() => {
  if (respawnStatus.totalRespawnProgress === 0) return 0
  return Math.min(
    100,
    (respawnStatus.currentRespawnProgress / respawnStatus.totalRespawnProgress) * 100
  )
})

const canConfirmRespawn = computed(() => {
  return respawnStatus.currentRespawnProgress >= respawnStatus.totalRespawnProgress
})

// 格式化复活时间 (秒数)
const formatRespawnTime = (seconds: number): string => {
  return Math.floor(seconds).toString() + 's'
}

// 复活操作处理
const handleFreeRespawn = (): void => {
  if (!respawnStatus.canFreeRespawn) return
  console.log('[MessageWindow] 请求免费复活')
  // TODO: 发送免费复活指令
}

const handlePayRespawn = (): void => {
  if (!respawnStatus.canPayForRespawn) return
  console.log('[MessageWindow] 请求付费复活, 花费:', respawnStatus.goldCostForRespawn)
  // TODO: 发送付费复活指令
}

const handleConfirmRespawn = (): void => {
  if (!canConfirmRespawn.value) return
  console.log('[MessageWindow] 确认复活')
  // TODO: 发送确认复活指令
}

// 复活倒计时开始时间
let respawnStartTime: number | null = null

// 更新复活状态
const updateRespawnStatus = (): void => {
  const robotId = mqttStore.currentRobotId
  const status = mqttStore.getRobotRespawnStatus(robotId)
  
  // 检查机器人是否阵亡
  let isRobotDead = false
  if (robotId > 100) {
    const robot = mqttStore.blueRobots.get(robotId)
    isRobotDead = robot?.isAlive === false
  } else {
    const robot = mqttStore.redRobots.get(robotId)
    isRobotDead = robot?.isAlive === false
  }
  
  if (status) {
    // 有 MQTT RespawnStatus 数据，使用它
    respawnStatus.isPendingRespawn = status.isPendingRespawn
    respawnStatus.totalRespawnProgress = status.totalRespawnProgress
    respawnStatus.currentRespawnProgress = status.currentRespawnProgress
    respawnStatus.canFreeRespawn = status.canFreeRespawn
    respawnStatus.goldCostForRespawn = status.goldCostForRespawn
    respawnStatus.canPayForRespawn = status.canPayForRespawn
    respawnStartTime = null
  } else if (isRobotDead) {
    // 没有 MQTT 数据但机器人阵亡，使用模拟进度
    if (respawnStartTime === null) {
      respawnStartTime = Date.now()
    }
    
    const elapsedSec = (Date.now() - respawnStartTime) / 1000
    const totalRespawnTime = 10 // 默认10秒复活时间
    
    respawnStatus.isPendingRespawn = false // 不使用这个，用 showRespawnPanel 计算
    respawnStatus.totalRespawnProgress = totalRespawnTime
    respawnStatus.currentRespawnProgress = Math.min(elapsedSec, totalRespawnTime)
    respawnStatus.canFreeRespawn = true
    respawnStatus.goldCostForRespawn = 50
    respawnStatus.canPayForRespawn = true
  } else {
    // 机器人存活，重置状态
    respawnStartTime = null
    respawnStatus.isPendingRespawn = false
    respawnStatus.currentRespawnProgress = 0
  }
}

// ==================== 配置 ====================
const config = ref<MessageYamlConfig | null>(null)
const messages = ref<ActiveMessage[]>([])
const lastTriggerTime = ref<Record<string, number>>({})
const previousValues = ref<Record<string, unknown>>({})
const gameStageMessageId = ref<string | null>(null)
const pauseMessageId = ref<string | null>(null)
let messageIdCounter = 0

// ==================== 计算属性 ====================
const visibleMessages = computed(() => {
  const maxMessages = config.value?.display.maxMessages ?? 5
  return messages.value.slice(0, maxMessages)
})

// ==================== 格式化倒计时 ====================
const formatCountdown = (seconds: number): string => {
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins}:${secs.toString().padStart(2, '0')}`
}

// ==================== 加载配置 ====================
const loadConfig = async (): Promise<void> => {
  try {
    if (window.api?.readYamlConfig) {
      const yamlContent = await window.api.readYamlConfig('MessageMQTTConfig.yaml')
      if (yamlContent) {
        config.value = yamlContent as MessageYamlConfig
        console.log('[MessageWindow] 配置加载成功:', config.value?.messages.length, '条规则')
      }
    }
  } catch (error) {
    console.error('[MessageWindow] 配置加载失败:', error)
    config.value = getDefaultConfig()
  }
}

const getDefaultConfig = (): MessageYamlConfig => ({
  messages: [],
  display: {
    maxMessages: 5,
    messageGap: 8,
    topOffset: 120,
    messageWidth: 360,
    animationDuration: 300
  }
})

// ==================== 消息管理 ====================
const addMessage = (msgConfig: MessageConfig): void => {
  const displayConfig = config.value?.display ?? getDefaultConfig().display

  if (msgConfig.cooldown) {
    const lastTime = lastTriggerTime.value[msgConfig.id] ?? 0
    if (Date.now() - lastTime < msgConfig.cooldown) {
      return
    }
  }

  lastTriggerTime.value[msgConfig.id] = Date.now()

  const text = msgConfig.messageTemplate
  const top = displayConfig.topOffset + messages.value.length * (70 + displayConfig.messageGap)

  const newMessage: ActiveMessage = {
    id: `msg-${++messageIdCounter}`,
    configId: msgConfig.id,
    level: msgConfig.level,
    title: msgConfig.title,
    text,
    subText: msgConfig.subText,
    duration: msgConfig.duration,
    top,
    createdAt: Date.now(),
    specialType: msgConfig.specialType,
    countdownPath: msgConfig.countdownPath,
    progressPath: msgConfig.progressPath,
    totalTime: msgConfig.totalTime
  }

  if (msgConfig.specialType?.startsWith('gameStage')) {
    if (gameStageMessageId.value) {
      dismissMessage(gameStageMessageId.value)
    }
    gameStageMessageId.value = newMessage.id
  }

  if (msgConfig.id === 'game_stage_pause') {
    if (pauseMessageId.value) {
      dismissMessage(pauseMessageId.value)
    }
    pauseMessageId.value = newMessage.id
    if (gameStageMessageId.value && gameStageMessageId.value !== newMessage.id) {
      const stageMsg = messages.value.find((m) => m.id === gameStageMessageId.value)
      if (stageMsg) {
        stageMsg.top = -1000
      }
    }
  }

  messages.value.push(newMessage)

  if (msgConfig.duration > 0) {
    setTimeout(() => {
      dismissMessage(newMessage.id)
    }, msgConfig.duration)
  }
}

const dismissMessage = (id: string): void => {
  const index = messages.value.findIndex((m) => m.id === id)
  if (index !== -1) {
    const msg = messages.value[index]

    if (msg.id === gameStageMessageId.value) {
      gameStageMessageId.value = null
    }
    if (msg.id === pauseMessageId.value) {
      pauseMessageId.value = null
      if (gameStageMessageId.value) {
        updateMessagePositions()
      }
    }

    messages.value.splice(index, 1)
    updateMessagePositions()
  }
}

const updateMessagePositions = (): void => {
  const displayConfig = config.value?.display ?? getDefaultConfig().display
  messages.value.forEach((msg, index) => {
    if (msg.top !== -1000) {
      msg.top = displayConfig.topOffset + index * (70 + displayConfig.messageGap)
    }
  })
}

// ==================== 获取 MQTT 值 ====================
const getMqttValue = (path: string): unknown => {
  const parts = path.split('.')
  let value: unknown = mqttStore

  if (parts[0] === 'currentRobot') {
    const robotId = mqttStore.currentRobotId
    const robot =
      robotId > 100 ? mqttStore.blueRobots.get(robotId) : mqttStore.redRobots.get(robotId)
    if (!robot) return undefined
    value = robot
    parts.shift()
  }

  for (const part of parts) {
    if (value === null || value === undefined) return undefined
    if (typeof value === 'object') {
      value = (value as Record<string, unknown>)[part]
    } else {
      return undefined
    }
  }

  return value
}

// ==================== 检查触发条件 ====================
const checkTrigger = (msgConfig: MessageConfig, currentValue: unknown): boolean => {
  const prevValue = previousValues.value[msgConfig.mqttPath]

  switch (msgConfig.trigger) {
    case 'changed':
      return prevValue !== undefined && prevValue !== currentValue
    case 'equals':
      if (msgConfig.previousValue !== undefined) {
        return currentValue === msgConfig.triggerValue && prevValue === msgConfig.previousValue
      }
      return currentValue === msgConfig.triggerValue && prevValue !== msgConfig.triggerValue
    case 'not_equals':
      return currentValue !== msgConfig.triggerValue
    case 'greater':
      return typeof currentValue === 'number' && currentValue > (msgConfig.triggerValue as number)
    case 'less':
      return (
        typeof currentValue === 'number' &&
        currentValue < (msgConfig.triggerValue as number) &&
        (prevValue === undefined ||
          typeof prevValue !== 'number' ||
          prevValue >= (msgConfig.triggerValue as number))
      )
    default:
      return false
  }
}

// ==================== 更新实时数据 ====================
const updateRealtimeData = (): void => {
  for (const msg of messages.value) {
    if (msg.specialType === 'gameStageCountdown' && msg.countdownPath) {
      const countdown = getMqttValue(msg.countdownPath)
      if (typeof countdown === 'number') {
        msg.countdown = countdown
      }
    }

    if (msg.specialType === 'gameStageProgress' && msg.progressPath && msg.totalTime) {
      const elapsedTime = getMqttValue(msg.progressPath)
      if (typeof elapsedTime === 'number') {
        msg.progress = Math.min((elapsedTime / msg.totalTime) * 100, 100)
      }
    }
  }
}

// ==================== 检查比赛阶段变化 ====================
const checkGameStageMessages = (): void => {
  if (!config.value) return

  const isPaused = getMqttValue('gameStatus.isPaused')
  const pauseConfig = config.value.messages.find((m) => m.id === 'game_stage_pause')

  if (isPaused === true && !pauseMessageId.value && pauseConfig) {
    addMessage(pauseConfig)
  } else if (isPaused !== true && pauseMessageId.value) {
    dismissMessage(pauseMessageId.value)
  }

  if (isPaused === true) return

  const currentStage = getMqttValue('gameStatus.currentStage')

  const stageConfigs = config.value.messages.filter(
    (m) =>
      m.specialType?.startsWith('gameStage') &&
      m.id !== 'game_stage_pause' &&
      m.trigger === 'equals' &&
      m.triggerValue === currentStage
  )

  if (stageConfigs.length > 0) {
    const stageConfig = stageConfigs[0]
    const existingMsg = messages.value.find((m) => m.configId === stageConfig.id)
    if (!existingMsg) {
      const otherStageIds = config.value.messages
        .filter(
          (m) =>
            m.specialType?.startsWith('gameStage') &&
            m.id !== stageConfig.id &&
            m.id !== 'game_stage_pause'
        )
        .map((m) => m.id)

      messages.value = messages.value.filter((m) => !otherStageIds.includes(m.configId))
      updateMessagePositions()

      addMessage(stageConfig)
    }
  }
}

// ==================== 监听 MQTT 数据变化 ====================
const checkMessages = (): void => {
  if (!config.value) return

  updateRealtimeData()
  updateRespawnStatus()
  checkGameStageMessages()

  for (const msgConfig of config.value.messages) {
    if (msgConfig.specialType?.startsWith('gameStage')) continue

    const currentValue = getMqttValue(msgConfig.mqttPath)

    if (checkTrigger(msgConfig, currentValue)) {
      addMessage(msgConfig)
    }

    previousValues.value[msgConfig.mqttPath] = currentValue
  }
}

// ==================== 生命周期 ====================
let checkInterval: ReturnType<typeof setInterval> | null = null

onMounted(async () => {
  await loadConfig()
  if (config.value) {
    for (const msgConfig of config.value.messages) {
      previousValues.value[msgConfig.mqttPath] = getMqttValue(msgConfig.mqttPath)
    }
  }
  checkInterval = setInterval(checkMessages, 100)
})

onUnmounted(() => {
  if (checkInterval) {
    clearInterval(checkInterval)
  }
})

// ==================== 暴露方法 ====================
defineExpose({
  showMessage: (level: MessageLevel, title: string, text: string, duration = 3000) => {
    const displayConfig = config.value?.display ?? getDefaultConfig().display
    const top = displayConfig.topOffset + messages.value.length * (70 + displayConfig.messageGap)

    const newMessage: ActiveMessage = {
      id: `msg-${++messageIdCounter}`,
      configId: 'manual',
      level,
      title,
      text,
      duration,
      top,
      createdAt: Date.now()
    }

    messages.value.push(newMessage)

    if (duration > 0) {
      setTimeout(() => {
        dismissMessage(newMessage.id)
      }, duration)
    }
  }
})
</script>

<style scoped>
/* ==================== 复活面板样式 ==================== */
.respawn-panel-overlay {
  position: fixed;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  z-index: 10000;
  pointer-events: auto;
}

.respawn-panel {
  width: 400px;
  background: linear-gradient(
    135deg,
    rgba(127, 29, 29, 0.75) 0%,
    rgba(153, 27, 27, 0.65) 50%,
    rgba(127, 29, 29, 0.75) 100%
  );
  border: 1px solid rgba(248, 113, 113, 0.4);
  border-radius: 16px;
  padding: 24px;
  backdrop-filter: blur(24px) saturate(1.2);
  -webkit-backdrop-filter: blur(24px) saturate(1.2);
  box-shadow:
    0 8px 32px rgba(0, 0, 0, 0.4),
    0 0 80px rgba(239, 68, 68, 0.15),
    inset 0 1px 0 rgba(255, 255, 255, 0.1),
    inset 0 -1px 0 rgba(0, 0, 0, 0.2);
}

.respawn-header {
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 20px;
}

.respawn-title {
  font-size: 22px;
  font-weight: 600;
  color: #fecaca;
  text-shadow:
    0 0 20px rgba(239, 68, 68, 0.6),
    0 2px 4px rgba(0, 0, 0, 0.5);
  letter-spacing: 2px;
}

.respawn-progress-section {
  margin-bottom: 20px;
}

.respawn-progress-label {
  font-size: 14px;
  color: #94a3b8;
  margin-bottom: 8px;
  text-align: center;
}

.respawn-progress-bar {
  height: 16px;
  background: rgba(0, 0, 0, 0.5);
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.1);
}

.respawn-progress-fill {
  height: 100%;
  background: linear-gradient(90deg, #ef4444, #f97316, #eab308);
  border-radius: 8px;
  transition: width 0.3s ease;
  box-shadow: 0 0 10px rgba(239, 68, 68, 0.5);
}

.respawn-countdown {
  font-size: 16px;
  font-weight: bold;
  color: #fbbf24;
  text-align: center;
  margin-top: 8px;
}

.respawn-buttons {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.respawn-buttons-row {
  display: flex;
  gap: 12px;
}

.respawn-btn {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 12px 16px;
  border: none;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
}

.respawn-btn .btn-icon {
  font-size: 18px;
}

.respawn-btn .btn-text {
  display: flex;
  flex-direction: column;
  align-items: center;
}

.respawn-btn .gold-cost {
  font-size: 11px;
  opacity: 0.8;
}

.free-btn {
  background: linear-gradient(135deg, #22c55e, #16a34a);
  color: white;
}

.free-btn:hover:not(.disabled) {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(34, 197, 94, 0.4);
}

.pay-btn {
  background: linear-gradient(135deg, #eab308, #ca8a04);
  color: white;
}

.pay-btn:hover:not(.disabled) {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(234, 179, 8, 0.4);
}

.confirm-btn {
  background: linear-gradient(135deg, #3b82f6, #2563eb);
  color: white;
  padding: 16px;
  font-size: 16px;
}

.confirm-btn:hover:not(.disabled) {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(59, 130, 246, 0.4);
}

.respawn-btn.disabled {
  background: #374151;
  color: #6b7280;
  cursor: not-allowed;
  opacity: 0.6;
}

/* 复活面板动画 */
.respawn-fade-enter-active,
.respawn-fade-leave-active {
  transition: all 0.3s ease;
}

.respawn-fade-enter-from,
.respawn-fade-leave-to {
  opacity: 0;
  transform: translate(-50%, -50%) scale(0.9);
}

/* ==================== 消息通知样式 ==================== */
.message-container {
  position: fixed;
  top: 0;
  left: 50%;
  transform: translateX(-50%);
  z-index: 9999;
  pointer-events: none;
  width: 360px;
}

.message-window {
  position: absolute;
  left: 0;
  width: 100%;
  pointer-events: auto;
  border-radius: 8px;
  overflow: hidden;
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  box-shadow:
    0 4px 20px rgba(0, 0, 0, 0.3),
    0 0 1px rgba(255, 255, 255, 0.1) inset;
  transition: top 0.3s ease;
}

.message-window.level-info {
  background: rgba(34, 197, 94, 0.25);
  border: 1px solid rgba(34, 197, 94, 0.4);
}

.message-window.level-warning {
  background: rgba(234, 179, 8, 0.25);
  border: 1px solid rgba(234, 179, 8, 0.4);
}

.message-window.level-danger {
  background: rgba(239, 68, 68, 0.25);
  border: 1px solid rgba(239, 68, 68, 0.4);
}

.message-content {
  display: flex;
  align-items: flex-start;
  padding: 12px 16px;
  gap: 12px;
}

.message-icon {
  flex-shrink: 0;
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  font-size: 14px;
  font-weight: bold;
}

.level-info .message-icon {
  background: rgba(34, 197, 94, 0.3);
  color: #22c55e;
}

.level-warning .message-icon {
  background: rgba(234, 179, 8, 0.3);
  color: #eab308;
}

.level-danger .message-icon {
  background: rgba(239, 68, 68, 0.3);
  color: #ef4444;
}

.message-body {
  flex: 1;
  min-width: 0;
}

.message-title {
  font-size: 14px;
  font-weight: 600;
  color: #fff;
  margin-bottom: 4px;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.5);
}

.message-text {
  font-size: 13px;
  color: rgba(255, 255, 255, 0.85);
  line-height: 1.4;
}

.countdown-display {
  font-size: 28px;
  font-weight: bold;
  color: #fff;
  font-family: 'Consolas', 'Monaco', monospace;
  text-shadow: 0 2px 4px rgba(0, 0, 0, 0.5);
  margin: 4px 0;
}

.message-sub-text {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.6);
  margin-top: 2px;
}

.progress-bar-container {
  height: 8px;
  background: rgba(255, 255, 255, 0.15);
  border-radius: 4px;
  overflow: hidden;
  margin: 8px 0;
}

.progress-bar-fill {
  height: 100%;
  background: linear-gradient(90deg, #22c55e, #4ade80);
  border-radius: 4px;
  transition: width 0.3s ease;
}

.level-warning .progress-bar-fill {
  background: linear-gradient(90deg, #eab308, #facc15);
}

.message-close {
  flex-shrink: 0;
  width: 20px;
  height: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.1);
  border: none;
  border-radius: 4px;
  color: rgba(255, 255, 255, 0.6);
  font-size: 14px;
  cursor: pointer;
  transition: all 0.2s;
}

.message-close:hover {
  background: rgba(255, 255, 255, 0.2);
  color: #fff;
}

.message-progress {
  height: 3px;
  background: rgba(255, 255, 255, 0.3);
  animation: progress-shrink linear forwards;
}

.level-info .message-progress {
  background: #22c55e;
}

.level-warning .message-progress {
  background: #eab308;
}

.level-danger .message-progress {
  background: #ef4444;
}

@keyframes progress-shrink {
  from {
    width: 100%;
  }
  to {
    width: 0%;
  }
}

.message-slide-enter-active {
  animation: slide-in 0.3s ease-out;
}

.message-slide-leave-active {
  animation: slide-out 0.3s ease-in;
}

@keyframes slide-in {
  from {
    opacity: 0;
    transform: translateY(-20px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes slide-out {
  from {
    opacity: 1;
    transform: translateX(0);
  }
  to {
    opacity: 0;
    transform: translateX(100%);
  }
}
</style>

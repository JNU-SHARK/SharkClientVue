<template>
  <div class="robot-state-manager">
    <div class="robot-status-body">
      <!-- 血量显示 -->
      <div class="status-row health-row">
        <div class="status-icon">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          >
            <path
              d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"
            ></path>
          </svg>
        </div>
        <div class="status-content">
          <div class="status-header">
            <span class="status-label">血量</span>
            <span
              class="status-value"
              :class="{
                critical: healthPercent < 30,
                warning: healthPercent < 50 && healthPercent >= 30
              }"
            >
              {{ robotHealth }} / {{ robotMaxHealth }}
            </span>
          </div>
          <div class="progress-bar health-bar">
            <div
              class="progress-fill"
              :class="{
                critical: healthPercent < 30,
                warning: healthPercent < 50 && healthPercent >= 30
              }"
              :style="{ width: healthPercent + '%' }"
            ></div>
          </div>
        </div>
      </div>

      <!-- 等级显示 -->
      <div class="status-row level-row">
        <div class="status-icon">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          >
            <polygon
              points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"
            ></polygon>
          </svg>
        </div>
        <div class="status-content">
          <div class="status-header level-header">
            <span class="status-label">等级</span>
            <div class="level-badges">
              <span
                v-for="i in maxLevel"
                :key="i"
                class="level-badge"
                :class="{ active: i <= robotLevel }"
                @click="switchLevel(i)"
                :title="`切换到等级 ${i}`"
                >{{ i }}</span
              >
            </div>
          </div>
        </div>
      </div>

      <!-- 功率显示 -->
      <div class="status-row power-row">
        <div class="status-icon">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          >
            <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"></path>
          </svg>
        </div>
        <div class="status-content">
          <div class="status-header">
            <span class="status-label">功率</span>
            <span class="status-value power-value" :class="{ boost: powerStatus.mode === 'boost' }">
              {{ currentPower }}W / {{ maxPowerByLevel }}W
            </span>
          </div>
          <div class="power-bar-container">
            <!-- 功率条背景 -->
            <div class="power-bar">
              <!-- 内部容器 -->
              <div class="power-bar-inner">
                <!-- 车辆消耗功率（绿色） -->
                <div
                  class="power-segment vehicle-power"
                  :style="{ width: vehiclePowerPercent + '%' }"
                ></div>
                <!-- 超电充能功率（蓝色，仅在正常模式且未充满时显示） -->
                <div
                  v-if="powerStatus.mode === 'normal' && powerStatus.chargingPower > 0"
                  class="power-segment charging-power"
                  :style="{ width: chargingPowerPercent + '%' }"
                ></div>
              </div>
              <!-- 超电放电功率（橙色，超过上限时显示） -->
              <div
                v-if="powerStatus.mode === 'boost'"
                class="power-segment boost-power"
                :style="{
                  left: '100%',
                  width: boostPowerPercent + '%'
                }"
              ></div>
            </div>
            <!-- 功率上限标记线 -->
            <div class="power-limit-marker"></div>
          </div>
          <!-- 超电状态指示 - 双条形显示（缓冲+超电） -->
          <div v-if="hasCapacitor" class="capacitor-bars">
            <!-- 缓冲能量条 -->
            <div class="cap-bar-row">
              <span class="cap-bar-label buffer">缓冲</span>
              <div class="cap-bar-track">
                <div
                  class="cap-bar-fill buffer"
                  :style="{ width: (bufferEnergy / maxBufferEnergy) * 100 + '%' }"
                ></div>
              </div>
              <span class="cap-bar-value buffer">{{ Math.round(bufferEnergy) }}</span>
            </div>
            <!-- 超电能量条 -->
            <div class="cap-bar-row">
              <span class="cap-bar-label capacitor">超电</span>
              <div class="cap-bar-track">
                <div
                  class="cap-bar-fill capacitor"
                  :style="{ width: (capacitorEnergy / maxCapacitorEnergy) * 100 + '%' }"
                ></div>
              </div>
              <span class="cap-bar-value capacitor">{{ Math.round(capacitorEnergy) }}</span>
            </div>
          </div>
          <!-- 无超电的机器人 -->
          <div v-else class="capacitor-bars">
            <div class="cap-bar-row">
              <span class="cap-bar-label buffer">缓冲</span>
              <div class="cap-bar-track">
                <div
                  class="cap-bar-fill buffer"
                  :style="{ width: (bufferEnergy / maxBufferEnergy) * 100 + '%' }"
                ></div>
              </div>
              <span class="cap-bar-value buffer">{{ Math.round(bufferEnergy) }}J</span>
            </div>
            <div class="cap-bar-row no-cap">
              <span class="cap-bar-label">超电</span>
              <span class="no-cap-text">（此车型无超电）</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 发弹量显示 -->
      <div class="status-row ammo-row">
        <div class="status-icon">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          >
            <circle cx="12" cy="12" r="10"></circle>
            <circle cx="12" cy="12" r="3"></circle>
          </svg>
        </div>
        <div class="status-content">
          <div class="status-header">
            <span class="status-label">剩余发弹量</span>
            <span class="status-value ammo-value" :class="{ low: ammoPercent < 20 }">
              {{ remainingAmmo }} 发
            </span>
          </div>
          <div class="progress-bar ammo-bar">
            <div
              class="progress-fill ammo-fill"
              :class="{ low: ammoPercent < 20 }"
              :style="{ width: ammoPercent + '%' }"
            ></div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'

// 导入类型（从 preload 类型定义）
import type { RobotConfigResult, RobotLevelConfig } from '../../../../preload/index.d'

// 导入类型和常量
import type { PowerStatus } from '../../../../components/Dashboard/types'
import {
  DEFAULT_ROBOT_HEALTH,
  DEFAULT_ROBOT_LEVEL,
  DEFAULT_ROBOT_AMMO,
  DEFAULT_ROBOT_POWER,
  DEFAULT_CAPACITOR_ENERGY,
  DEFAULT_MAX_CAPACITOR_ENERGY,
  DEFAULT_BUFFER_ENERGY,
  DEFAULT_MAX_BUFFER_ENERGY
} from '../../../../components/Dashboard/constants'

// ==================== Props 定义 ====================
interface Props {
  /** 机器人名称（用于加载配置） */
  robotName?: string
  /** 来自父组件的检测结果（可用于触发能量更新等逻辑） */
  detectionResults?: unknown[]
  /** 是否启用状态模拟 */
  enableSimulation?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  robotName: '',
  detectionResults: () => [],
  enableSimulation: false
})

// ==================== Emits 定义 ====================
const emit = defineEmits<{
  /** 等级变化事件 */
  (e: 'level-change', level: number): void
  /** 血量变化事件 */
  (e: 'health-change', health: number, maxHealth: number): void
  /** 能量变化事件 */
  (e: 'energy-change', buffer: number, capacitor: number): void
  /** 配置加载完成事件 */
  (e: 'config-loaded', config: RobotConfigResult | null): void
  /** 状态同步事件（用于同步到全局状态） */
  (e: 'status-sync', status: RobotStatusUpdate): void
}>()

// ==================== Pinia Store 集成 ====================
import { useDashboardStore } from '../../store/modules/dashboard'
import { storeToRefs } from 'pinia'
const store = useDashboardStore()
const { selectedRobot, enableSimulation: storeEnableSimulation } = storeToRefs(store)

// ==================== 类型定义 ====================
interface RobotStatusUpdate {
  bufferEnergy: number
  actualEnergy: number
  maxBufferEnergy: number
  maxActualEnergy: number
  hasCapacitor: boolean
}

// ==================== 内部状态 ====================
// 机器人配置
const currentRobotConfig = ref<RobotConfigResult | null>(null)

// 本车状态信息
const robotHealth = ref(DEFAULT_ROBOT_HEALTH)
const robotMaxHealth = ref(DEFAULT_ROBOT_HEALTH)
const robotLevel = ref(DEFAULT_ROBOT_LEVEL)
const remainingAmmo = ref(DEFAULT_ROBOT_AMMO)
const maxAmmo = ref(DEFAULT_ROBOT_AMMO)

// 功率系统
const currentPower = ref(DEFAULT_ROBOT_POWER)
const capacitorEnergy = ref(DEFAULT_CAPACITOR_ENERGY)
const maxCapacitorEnergy = ref(DEFAULT_MAX_CAPACITOR_ENERGY)

// 缓冲能量系统
const bufferEnergy = ref(DEFAULT_BUFFER_ENERGY)
const maxBufferEnergy = ref(DEFAULT_MAX_BUFFER_ENERGY)

// 模拟定时器
let simulationTimer: number | null = null

// ==================== 计算属性 ====================
/** 当前机器人的等级配置 */
const currentLevelConfig = computed<RobotLevelConfig | null>(() => {
  if (!currentRobotConfig.value) return null
  const typeConfig = currentRobotConfig.value.typeConfig
  return typeConfig.levels[robotLevel.value] || null
})

/** 是否有超级电容 */
const hasCapacitor = computed(() => {
  return currentRobotConfig.value?.typeConfig.hasCapacitor ?? true
})

/** 最大等级 */
const maxLevel = computed(() => {
  return currentRobotConfig.value?.typeConfig.maxLevel ?? 3
})

/** 当前等级的功率上限 */
const maxPowerByLevel = computed(() => {
  return currentLevelConfig.value?.maxPower ?? 45
})

/** 血量百分比 */
const healthPercent = computed(() => Math.round((robotHealth.value / robotMaxHealth.value) * 100))

/** 弹药百分比 */
const ammoPercent = computed(() => Math.round((remainingAmmo.value / maxAmmo.value) * 100))

/** 功率状态 */
const powerStatus = computed<PowerStatus>(() => {
  const maxPower = maxPowerByLevel.value
  const power = currentPower.value
  const capEnergy = capacitorEnergy.value
  const maxCap = maxCapacitorEnergy.value

  if (power <= maxPower) {
    // 功率未达上限：正常模式
    const vehiclePower = power
    const remainingPower = maxPower - power
    const chargingPower = capEnergy < maxCap ? Math.min(remainingPower, maxCap - capEnergy) : 0

    return {
      mode: 'normal',
      vehiclePower,
      chargingPower,
      boostPower: 0,
      totalPower: vehiclePower + chargingPower,
      maxPower,
      capacitorPercent: maxCap > 0 ? (capEnergy / maxCap) * 100 : 0
    }
  } else {
    // 功率超限：boost 模式
    const boostPower = power - maxPower

    return {
      mode: 'boost',
      vehiclePower: maxPower,
      chargingPower: 0,
      boostPower,
      totalPower: power,
      maxPower,
      capacitorPercent: maxCap > 0 ? (capEnergy / maxCap) * 100 : 0
    }
  }
})

/** 车辆功率百分比 */
const vehiclePowerPercent = computed(() => {
  const maxPower = maxPowerByLevel.value
  return Math.min(100, Math.round((powerStatus.value.vehiclePower / maxPower) * 1000) / 10)
})

/** 充电功率百分比 */
const chargingPowerPercent = computed(() => {
  const maxPower = maxPowerByLevel.value
  const charging = Math.round((powerStatus.value.chargingPower / maxPower) * 1000) / 10
  const vehicle = vehiclePowerPercent.value
  return Math.min(100 - vehicle, charging)
})

/** Boost 功率百分比 */
const boostPowerPercent = computed(() => {
  const maxPower = maxPowerByLevel.value
  return Math.round((powerStatus.value.boostPower / maxPower) * 500) / 10
})

// ==================== 方法 ====================
/**
 * 加载机器人配置
 */
async function loadRobotConfig(robotName: string): Promise<void> {
  if (!robotName || !window.api?.getRobotConfigByName) return

  try {
    const config = await window.api.getRobotConfigByName(robotName)
    currentRobotConfig.value = config

    if (config) {
      console.log('[RobotStateManager] 加载机器人配置:', robotName, config)

      // 重置等级到 1（或当前等级如果有效）
      if (robotLevel.value > config.typeConfig.maxLevel) {
        robotLevel.value = 1
      }

      // 应用配置
      applyRobotLevelConfig()

      // 加载 MQTT Proto 配置
      console.log('[RobotStateManager] 开始加载 MQTT Proto 配置...')
      import('../../store/modules/mqtt_data')
        .then(({ useMqttDataStore }) => {
          const mqttDataStore = useMqttDataStore()
          return mqttDataStore.loadRobotProtoConfig(robotName)
        })
        .then(() => {
          console.log('[RobotStateManager] Proto 配置加载完成')
        })
        .catch((err) => {
          console.error('[RobotStateManager] 加载 Proto 配置失败:', err)
        })

      // 发出配置加载完成事件
      emit('config-loaded', config)
    }
  } catch (error) {
    console.warn('[RobotStateManager] 加载机器人配置失败:', error)
    emit('config-loaded', null)
  }
}

/**
 * 切换等级
 */
function switchLevel(level: number): void {
  if (level >= 1 && level <= maxLevel.value) {
    robotLevel.value = level
    store.updateRobotLevel(level)
    emit('level-change', level)
  }
}

/**
 * 更新血量
 */
function updateHp(hp: number, maxHp?: number): void {
  if (maxHp !== undefined) {
    robotMaxHealth.value = maxHp
  }
  robotHealth.value = Math.max(0, Math.min(robotMaxHealth.value, hp))
  store.updateRobotHealth(robotHealth.value, robotMaxHealth.value)
  emit('health-change', robotHealth.value, robotMaxHealth.value)
}

/**
 * 更新能量（缓冲+超电）
 */
function updateEnergy(buffer: number, capacitor: number): void {
  bufferEnergy.value = Math.max(0, Math.min(maxBufferEnergy.value, buffer))
  capacitorEnergy.value = Math.max(0, Math.min(maxCapacitorEnergy.value, capacitor))
  store.updateRobotEnergy(bufferEnergy.value, capacitorEnergy.value)
  emit('energy-change', bufferEnergy.value, capacitorEnergy.value)
  syncToGlobalStatus()
}

/**
 * 应用当前等级配置
 */
function applyRobotLevelConfig(): void {
  const levelConfig = currentLevelConfig.value
  if (!levelConfig) return

  // 更新最大血量
  robotMaxHealth.value = levelConfig.maxHealth
  if (robotHealth.value > robotMaxHealth.value) {
    robotHealth.value = robotMaxHealth.value
  }

  // 更新超电容量上限
  if (hasCapacitor.value) {
    maxCapacitorEnergy.value = levelConfig.capacitorMax
    if (capacitorEnergy.value > maxCapacitorEnergy.value) {
      capacitorEnergy.value = maxCapacitorEnergy.value
    }
  } else {
    maxCapacitorEnergy.value = 0
    capacitorEnergy.value = 0
  }

  // 更新缓冲能量
  bufferEnergy.value = levelConfig.bufferEnergy
  maxBufferEnergy.value = levelConfig.bufferEnergy

  // 同步到全局状态
  syncToGlobalStatus()

  console.log('[RobotStateManager] 应用等级配置:', {
    level: robotLevel.value,
    maxHealth: robotMaxHealth.value,
    maxPower: levelConfig.maxPower,
    bufferEnergy: levelConfig.bufferEnergy,
    capacitorMax: levelConfig.capacitorMax,
    hasCapacitor: hasCapacitor.value
  })
}

/**
 * 同步状态到全局（发出事件供父组件处理）
 */
function syncToGlobalStatus(): void {
  emit('status-sync', {
    bufferEnergy: bufferEnergy.value,
    actualEnergy: capacitorEnergy.value,
    maxBufferEnergy: maxBufferEnergy.value,
    maxActualEnergy: maxCapacitorEnergy.value,
    hasCapacitor: hasCapacitor.value
  })
}

/**
 * 启动状态模拟
 */
function startStatusSimulation(): void {
  if (simulationTimer || !props.enableSimulation) return

  const startTime = performance.now()
  const round1 = (v: number): number => Math.round(v * 10) / 10

  simulationTimer = window.setInterval(() => {
    const elapsedSeconds = (performance.now() - startTime) / 1000
    const maxPower = maxPowerByLevel.value

    // 模拟功率变化
    const basePower = maxPower * 0.8
    const powerVariation = Math.sin(elapsedSeconds * 0.5) * maxPower * 0.4
    const randomNoise = (Math.random() - 0.5) * maxPower * 0.2
    currentPower.value = round1(
      Math.max(10, Math.min(maxPower * 1.5, basePower + powerVariation + randomNoise))
    )

    // 模拟血量变化
    const healthDecay = Math.random() < 0.1 ? Math.random() * 20 : 0
    const healthRegen = Math.random() < 0.02 ? Math.random() * 50 : 0
    robotHealth.value = round1(
      Math.max(0, Math.min(robotMaxHealth.value, robotHealth.value - healthDecay + healthRegen))
    )

    // 模拟超电充放电
    const power = currentPower.value
    if (hasCapacitor.value) {
      if (power < maxPower) {
        const chargePower = (maxPower - power) * 0.5
        capacitorEnergy.value = round1(
          Math.min(maxCapacitorEnergy.value, capacitorEnergy.value + chargePower * 0.1)
        )
      } else if (power > maxPower) {
        const dischargePower = power - maxPower
        capacitorEnergy.value = round1(Math.max(0, capacitorEnergy.value - dischargePower * 0.1))
      }
    }

    // 模拟缓冲能量消耗
    if (power > maxPower && capacitorEnergy.value <= 0) {
      const overPower = power - maxPower
      bufferEnergy.value = round1(Math.max(0, bufferEnergy.value - overPower * 0.05))
    }

    // 缓冲能量缓慢恢复
    if (power <= maxPower && bufferEnergy.value < maxBufferEnergy.value) {
      bufferEnergy.value = round1(Math.min(maxBufferEnergy.value, bufferEnergy.value + 1.0))
    }

    // 同步状态
    syncToGlobalStatus()
  }, 200)
}

/**
 * 停止状态模拟
 */
function stopStatusSimulation(): void {
  if (simulationTimer) {
    clearInterval(simulationTimer)
    simulationTimer = null
  }
}

// ==================== 监听器 ====================
// 监听机器人名称变化
watch(
  () => props.robotName || selectedRobot.value,
  async (newName) => {
    if (newName) {
      await loadRobotConfig(newName)
    }
  },
  { immediate: true }
)

// 监听等级变化
watch(robotLevel, () => {
  applyRobotLevelConfig()
})

// 监听能量变化，同步到全局状态
watch([bufferEnergy, capacitorEnergy], () => {
  syncToGlobalStatus()
})

// 监听模拟开关
watch(
  () => props.enableSimulation || storeEnableSimulation.value,
  (enabled) => {
    if (enabled) {
      startStatusSimulation()
    } else {
      stopStatusSimulation()
    }
  },
  { immediate: true }
)

// ==================== 生命周期 ====================
onMounted(() => {
  // 初始化时同步状态到全局
  syncToGlobalStatus()

  if (props.enableSimulation || storeEnableSimulation.value) {
    startStatusSimulation()
  }
})

onUnmounted(() => {
  stopStatusSimulation()
})

// ==================== 暴露方法供父组件调用 ====================
defineExpose({
  /** 加载机器人配置 */
  loadRobotConfig,
  /** 切换等级 */
  switchLevel,
  /** 更新血量 */
  updateHp,
  /** 更新能量 */
  updateEnergy,
  /** 应用当前等级配置 */
  applyRobotLevelConfig,
  /** 获取当前等级配置 */
  getCurrentLevelConfig: () => currentLevelConfig.value,
  /** 获取最大功率 */
  getMaxPower: () => maxPowerByLevel.value,
  /** 获取是否有超电 */
  getHasCapacitor: () => hasCapacitor.value,
  /** 获取当前状态 */
  getStatus: () => ({
    health: robotHealth.value,
    maxHealth: robotMaxHealth.value,
    level: robotLevel.value,
    power: currentPower.value,
    maxPower: maxPowerByLevel.value,
    bufferEnergy: bufferEnergy.value,
    capacitorEnergy: capacitorEnergy.value,
    hasCapacitor: hasCapacitor.value
  })
})
</script>

<style scoped>
/* 本车状态面板样式 */
.robot-state-manager {
  width: 100%;
}

.robot-status-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.robot-status-body .status-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 0;
  border-bottom: none;
}

.robot-status-body .status-icon {
  flex-shrink: 0;
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.06);
  border-radius: 8px;
}

.robot-status-body .status-icon svg {
  opacity: 0.7;
}

.robot-status-body .health-row .status-icon {
  background: rgba(239, 68, 68, 0.15);
}
.robot-status-body .health-row .status-icon svg {
  stroke: #f87171;
}

.robot-status-body .level-row .status-icon {
  background: rgba(251, 191, 36, 0.15);
}
.robot-status-body .level-row .status-icon svg {
  stroke: #fbbf24;
}

.robot-status-body .ammo-row .status-icon {
  background: rgba(59, 130, 246, 0.15);
}
.robot-status-body .ammo-row .status-icon svg {
  stroke: #60a5fa;
}

.robot-status-body .status-content {
  flex: 1;
  min-width: 0;
}

.robot-status-body .status-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 6px;
}

.robot-status-body .status-label {
  font-size: 13px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.7);
  font-family: var(--font-tech-cn);
  letter-spacing: 1px;
}

.robot-status-body .status-value {
  font-size: 14px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.9);
  font-family: var(--font-tech-mono);
}

.robot-status-body .status-value.critical {
  color: #f87171;
  animation: pulse-critical 1s infinite;
}

.robot-status-body .status-value.warning {
  color: #fbbf24;
}

.robot-status-body .ammo-value.low {
  color: #60a5fa;
}

/* 进度条 - 斜切风格 */
.robot-status-body .progress-bar {
  height: 6px;
  background: rgba(255, 255, 255, 0.08);
  border-radius: 2px;
  transform: skewX(-20deg);
  overflow: hidden;
  position: relative;
  border: 1px solid rgba(255, 255, 255, 0.1);
}

.robot-status-body .progress-fill {
  position: absolute;
  top: 0;
  left: 0;
  height: 100%;
  border-radius: 1px;
  transition: width 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.robot-status-body .health-bar .progress-fill {
  background: linear-gradient(90deg, #22c55e, #4ade80);
  box-shadow: 0 0 8px rgba(34, 197, 94, 0.6);
}

.robot-status-body .health-bar .progress-fill.warning {
  background: linear-gradient(90deg, #f59e0b, #fbbf24);
  box-shadow: 0 0 8px rgba(245, 158, 11, 0.6);
}

.robot-status-body .health-bar .progress-fill.critical {
  background: linear-gradient(90deg, #dc2626, #f87171);
  box-shadow: 0 0 8px rgba(220, 38, 38, 0.6);
  animation: pulse-bar 1s infinite;
}

.robot-status-body .ammo-bar .progress-fill {
  background: linear-gradient(90deg, #3b82f6, #60a5fa);
  box-shadow: 0 0 8px rgba(59, 130, 246, 0.6);
}

.robot-status-body .ammo-bar .progress-fill.low {
  background: linear-gradient(90deg, #1d4ed8, #3b82f6);
  box-shadow: 0 0 8px rgba(29, 78, 216, 0.6);
}

/* 等级显示 - 徽章样式 */
.robot-status-body .level-header {
  align-items: center;
}

.robot-status-body .level-badges {
  display: flex;
  gap: 4px;
  align-items: center;
}

.robot-status-body .level-badge {
  width: 22px;
  height: 22px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 700;
  font-family: var(--font-tech-display);
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.08);
  color: rgba(255, 255, 255, 0.3);
  border: 1px solid rgba(255, 255, 255, 0.1);
  transition: all 0.3s ease;
  cursor: pointer;
}

.robot-status-body .level-badge:hover {
  background: rgba(251, 191, 36, 0.15);
  border-color: rgba(251, 191, 36, 0.3);
}

.robot-status-body .level-badge.active {
  background: linear-gradient(135deg, rgba(251, 191, 36, 0.3), rgba(245, 158, 11, 0.2));
  color: #fbbf24;
  border-color: rgba(251, 191, 36, 0.5);
  box-shadow: 0 0 8px rgba(251, 191, 36, 0.4);
}

/* 功率显示 */
.robot-status-body .power-row .status-icon {
  background: rgba(34, 197, 94, 0.15);
}
.robot-status-body .power-row .status-icon svg {
  stroke: #4ade80;
}

.robot-status-body .power-value {
  font-family: var(--font-tech-mono);
  color: #4ade80;
}

.robot-status-body .power-value.boost {
  color: #f59e0b;
  animation: pulse-boost 1s ease-in-out infinite;
}

@keyframes pulse-boost {
  0%,
  100% {
    opacity: 1;
    text-shadow: 0 0 8px rgba(245, 158, 11, 0.6);
  }
  50% {
    opacity: 0.8;
    text-shadow: 0 0 12px rgba(245, 158, 11, 0.8);
  }
}

.power-bar-container {
  position: relative;
  margin-top: 4px;
}

.power-bar {
  height: 8px;
  background: rgba(255, 255, 255, 0.08);
  border-radius: 2px;
  transform: skewX(-20deg);
  overflow: visible;
  position: relative;
  border: 1px solid rgba(255, 255, 255, 0.1);
}

.power-bar-inner {
  display: flex;
  height: 100%;
  width: 100%;
  overflow: hidden;
  border-radius: 1px;
}

.power-segment {
  height: 100%;
  flex-shrink: 0;
  transition: width 0.15s ease-out;
}

.power-segment.boost-power {
  position: absolute;
  top: 0;
}

.power-segment.vehicle-power {
  background: linear-gradient(90deg, #22c55e, #4ade80);
  box-shadow: 0 0 8px rgba(34, 197, 94, 0.6);
}

.power-segment.charging-power {
  background: linear-gradient(90deg, #3b82f6, #60a5fa);
  box-shadow: 0 0 8px rgba(59, 130, 246, 0.6);
  opacity: 0.8;
  animation: charging-pulse 1.5s ease-in-out infinite;
}

@keyframes charging-pulse {
  0%,
  100% {
    opacity: 0.7;
  }
  50% {
    opacity: 1;
  }
}

.power-segment.boost-power {
  background: linear-gradient(90deg, #f59e0b, #fbbf24);
  box-shadow: 0 0 12px rgba(245, 158, 11, 0.8);
  border-radius: 1px;
  animation: boost-glow 0.5s ease-in-out infinite alternate;
}

@keyframes boost-glow {
  from {
    box-shadow: 0 0 8px rgba(245, 158, 11, 0.6);
  }
  to {
    box-shadow: 0 0 16px rgba(245, 158, 11, 1);
  }
}

.power-limit-marker {
  position: absolute;
  right: 0;
  top: -2px;
  bottom: -2px;
  width: 2px;
  background: rgba(255, 255, 255, 0.5);
  transform: skewX(-20deg);
}

/* 超电能量条形显示 */
.capacitor-bars {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 6px;
}

.cap-bar-row {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
}

.cap-bar-row.no-cap {
  opacity: 0.5;
}

.cap-bar-label {
  min-width: 28px;
  font-family: var(--font-tech-cn);
  font-weight: 500;
  color: rgba(255, 255, 255, 0.5);
  text-align: right;
}

.cap-bar-label.buffer {
  color: #22d3ee;
}

.cap-bar-label.capacitor {
  color: #fbbf24;
}

.cap-bar-track {
  flex: 1;
  height: 6px;
  background: rgba(255, 255, 255, 0.08);
  border-radius: 1px;
  transform: skewX(-20deg);
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.1);
}

.cap-bar-fill {
  height: 100%;
  transition: width 0.15s ease-out;
}

.cap-bar-fill.buffer {
  background: linear-gradient(90deg, #0891b2, #22d3ee);
  box-shadow: 0 0 6px rgba(34, 211, 238, 0.5);
}

.cap-bar-fill.capacitor {
  background: linear-gradient(90deg, #d97706, #fbbf24);
  box-shadow: 0 0 6px rgba(251, 191, 36, 0.5);
}

.cap-bar-value {
  min-width: 28px;
  font-family: var(--font-tech-mono);
  font-weight: 600;
  text-align: right;
  color: rgba(255, 255, 255, 0.6);
}

.cap-bar-value.buffer {
  color: #22d3ee;
}

.cap-bar-value.capacitor {
  color: #fbbf24;
}

.no-cap-text {
  color: rgba(255, 255, 255, 0.4);
  font-size: 10px;
  font-style: italic;
}

@keyframes pulse-critical {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.6;
  }
}

@keyframes pulse-bar {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.7;
  }
}
</style>

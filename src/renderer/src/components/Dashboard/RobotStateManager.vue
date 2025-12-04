<template>
  <div class="robot-state-manager">
    <div class="robot-status-main">
      <!-- 左侧：头像与等级 -->
      <div class="avatar-section">
        <div class="avatar-circle">
          <!-- 机器人图片 (暂时用 CSS 渐变代替) -->
          <div class="robot-img-placeholder"></div>
          <!-- 机器人 ID -->
          <div class="robot-id-badge">{{ robotId % 100 }}</div>
        </div>
        <!-- 等级指示器 (叠加在左上角) -->
        <div class="level-overlay">
          <RobotLevelDisplay :current-level="robotLevel" />
        </div>
      </div>

      <!-- 右侧：状态条 -->
      <div class="bars-section">
        <RobotHealthBar :current-health="robotHealth" :max-health="robotMaxHealth" />
        <RobotPowerDisplay
          :current-power="currentPower"
          :max-power="robotMaxPower"
          :current-buffer-energy="robotBufferEnergy"
          :max-buffer-energy="robotMaxBufferEnergy"
          :current-capacitor-energy="capacitorEnergy"
          :max-capacitor-energy="maxCapacitorEnergy"
          :has-capacitor="hasCapacitor"
        />
      </div>
    </div>

    <!-- 底部：模块状态 -->
    <RobotModuleStatus :module-status="robotModuleStatus" />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import { useMqttDataStore } from '../../store/modules/mqtt_data'
import RobotHealthBar from './RobotStatus/RobotHealthBar.vue'
import RobotLevelDisplay from './RobotStatus/RobotLevelDisplay.vue'
import RobotPowerDisplay from './RobotStatus/RobotPowerDisplay.vue'
import RobotModuleStatus from './RobotStatus/RobotModuleStatus.vue'

// ==================== Props ====================
interface Props {
  /** 机器人 ID（从 MQTT 数据获取） */
  robotId?: number
}

const props = withDefaults(defineProps<Props>(), {
  robotId: 1 // 默认红方1号英雄
})

// ==================== MQTT Store ====================
const mqttStore = useMqttDataStore()

// ==================== 计算属性 - 从 MQTT Store 获取数据 ====================
/** 当前机器人数据 */
const currentRobot = computed(() => {
  const team = props.robotId < 100 ? 'red' : 'blue'
  const robotMap = team === 'red' ? mqttStore.redRobots : mqttStore.blueRobots
  return robotMap.get(props.robotId) || null
})

/** 血量 */
const robotHealth = computed(() => currentRobot.value?.currentHealth ?? 0)
const robotMaxHealth = computed(() => currentRobot.value?.maxHealth ?? 600)

/** 等级 */
const robotLevel = computed(() => currentRobot.value?.level ?? 1)

/** 功率 */
const currentPower = ref(0) // 当前功率（暂时用ref，未来从MQTT获取）
const robotMaxPower = computed(() => currentRobot.value?.maxPower ?? 45)

/** 能量 */
const robotBufferEnergy = computed(() => currentRobot.value?.currentBufferEnergy ?? 0)
const robotMaxBufferEnergy = computed(() => currentRobot.value?.maxBufferEnergy ?? 60)
const capacitorEnergy = ref(0) // 超电能量（暂时用ref，未来可能从自定义数据获取）
const maxCapacitorEnergy = ref(200) // 超电最大值（根据机器人类型设定）

/** 模块状态 */
const robotModuleStatus = computed(() => currentRobot.value?.moduleStatus ?? null)

/** 是否有超级电容（根据机器人 ID 判断） */
const hasCapacitor = computed(() => {
  // 英雄(1/101)、步兵(3/4/103/104)、平衡步兵(5/105)、哨兵(7/107) 有超级电容
  const id = props.robotId % 100
  return [1, 3, 4, 5, 7].includes(id)
})

// ==================== 监听机器人ID变化 ====================
watch(
  () => props.robotId,
  (newId) => {
    console.log('[RobotStateManager] 机器人ID切换:', newId)
    // 重置本地状态
    currentPower.value = 0
    capacitorEnergy.value = 0
  },
  { immediate: true }
)

// ==================== 生命周期 ====================
onMounted(() => {
  console.log('[RobotStateManager] 组件挂载, 机器人ID:', props.robotId)
})
</script>

<style scoped>
.robot-state-manager {
  width: 100%;
  max-width: 500px; /* 限制最大宽度 */
  font-family: 'Microsoft YaHei', sans-serif;
}

.robot-status-main {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 4px;
}

.avatar-section {
  position: relative;
  width: 80px;
  height: 80px;
  flex-shrink: 0;
}

.avatar-circle {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  background: rgba(15, 23, 42, 0.8);
  border: 2px solid #3b82f6;
  box-shadow: 0 0 15px rgba(59, 130, 246, 0.4);
  position: relative;
  overflow: hidden;
}

.robot-img-placeholder {
  width: 100%;
  height: 100%;
  background: radial-gradient(circle at 30% 30%, #60a5fa, #1e3a8a);
  opacity: 0.8;
}

.robot-id-badge {
  position: absolute;
  bottom: 0;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(0, 0, 0, 0.8);
  color: #fff;
  font-size: 20px;
  font-weight: bold;
  width: 30px;
  height: 30px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  border: 1px solid #fff;
  box-shadow: 0 2px 4px rgba(0,0,0,0.5);
  font-family: 'Orbitron', monospace;
}

.level-overlay {
  position: absolute;
  top: -5px;
  left: -5px;
  z-index: 10;
}

.bars-section {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0; /* 防止 flex 子项溢出 */
}
</style>

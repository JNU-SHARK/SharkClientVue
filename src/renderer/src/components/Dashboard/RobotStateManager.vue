<template>
  <div class="robot-state-manager">
    <div class="robot-status-body">
      <RobotHealthBar :current-health="robotHealth" :max-health="robotMaxHealth" />
      <RobotLevelDisplay :current-level="robotLevel" :max-level="3" />
      <RobotPowerDisplay
        :current-power="currentPower"
        :max-power="robotMaxPower"
        :current-buffer-energy="robotBufferEnergy"
        :max-buffer-energy="robotMaxBufferEnergy"
        :current-capacitor-energy="capacitorEnergy"
        :max-capacitor-energy="maxCapacitorEnergy"
        :has-capacitor="hasCapacitor"
      />
      <RobotAmmoDisplay :remaining-ammo="robotAmmo" :max-ammo="500" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import { useMqttDataStore } from '../../store/modules/mqtt_data'
import RobotHealthBar from './RobotStatus/RobotHealthBar.vue'
import RobotLevelDisplay from './RobotStatus/RobotLevelDisplay.vue'
import RobotPowerDisplay from './RobotStatus/RobotPowerDisplay.vue'
import RobotAmmoDisplay from './RobotStatus/RobotAmmoDisplay.vue'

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

/** 弹药 */
const robotAmmo = computed(() => currentRobot.value?.remainingAmmo ?? 0)

/** 功率 */
const currentPower = ref(0) // 当前功率（暂时用ref，未来从MQTT获取）
const robotMaxPower = computed(() => currentRobot.value?.maxPower ?? 45)

/** 能量 */
const robotBufferEnergy = computed(() => currentRobot.value?.currentBufferEnergy ?? 0)
const robotMaxBufferEnergy = computed(() => currentRobot.value?.maxBufferEnergy ?? 60)
const capacitorEnergy = ref(0) // 超电能量（暂时用ref，未来可能从自定义数据获取）
const maxCapacitorEnergy = ref(200) // 超电最大值（根据机器人类型设定）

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
}

.robot-status-body {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
</style>

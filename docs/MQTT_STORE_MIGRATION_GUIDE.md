# MQTT Store 完全重写指南

## 📋 变更概览

`mqtt_data.ts` Store 已完全重写，基于 RoboMaster 2026 完整协议 (messages.proto V1.0.0)。

## 🔥 重大变更

### 1. 数据结构变化

#### 旧版本（已废弃）
```typescript
// 单一的 RadarData 对象包含所有机器人
const radarData = ref<RadarData>({
  gameStage: CurrentStage.NOT_STARTED,
  remainingTime: 0,
  robots: [],
  timestamp: 0
})

// 简单的机器人状态
const redRobots = ref<Map<number, RobotStatus>>(new Map())
```

#### 新版本
```typescript
// 分离的比赛状态和全局单位状态
const gameStatus = ref<GameStatus>({
  currentRound: 1,
  totalRounds: 3,
  redScore: 0,
  blueScore: 0,
  currentStage: CurrentStage.NOT_STARTED,
  stageCountdownSec: 0,
  stageElapsedSec: 0,
  isPaused: false
})

const globalUnitStatus = ref<GlobalUnitStatus>({
  baseHealth: 5000,
  baseStatus: BaseStatus.INVINCIBLE,
  baseShield: 0,
  outpostHealth: 1500,
  outpostStatus: OutpostStatus.INVINCIBLE,
  robotHealth: [],
  robotBullets: [],
  totalDamageRed: 0,
  totalDamageBlue: 0
})

// 完整的机器人数据结构（合并静态+动态+位置+模块）
interface RobotData {
  robotId: number
  robotType: number
  team: 'red' | 'blue'
  currentHealth: number
  maxHealth: number
  currentHeat: number
  maxHeat: number
  currentChassisEnergy: number
  maxChassisEnergy: number
  currentBufferEnergy: number
  maxBufferEnergy: number
  remainingAmmo: number
  level: number
  currentExperience: number
  x: number
  y: number
  z: number
  yaw: number
  moduleStatus: RobotModuleStatus | null
  isAlive: boolean
  isPendingRespawn: boolean
  isOutOfCombat: boolean
  lastUpdate: number
}
```

### 2. 新增数据

```typescript
// 后勤系统
const logisticsStatus = ref<GlobalLogisticsStatus>()

// Buff 系统
const activeBuffs = ref<Buff[]>([])

// 判罚系统
const penaltyInfo = ref<PenaltyInfo | null>(null)

// 事件系统
const eventHistory = ref<Event[]>([])

// 特殊单位
const sentinelStatus = ref<SentinelStatusSync | null>(null)
const runeStatus = ref<RuneStatusSync>()
const airSupportStatus = ref<AirSupportStatusSync>()

// 机器人受伤统计
const injuryStats = reactive<Map<number, RobotInjuryStat>>(new Map())

// 机器人复活状态
const respawnStatus = reactive<Map<number, RobotRespawnStatus>>(new Map())
```

### 3. 移除的功能

以下旧版本功能已移除（未实装）：

- ❌ `currentDetections` - 检测结果（将使用独立协议）
- ❌ `detectionHistory` - 检测历史
- ❌ `pendingCommands` - 控制命令队列
- ❌ `sentCommands` - 已发送命令历史
- ❌ `sendCommand()` - 发送命令方法
- ❌ `generateHeartbeat()` - 心跳生成方法

## 📦 API 变更

### 状态访问

#### 旧版本
```typescript
const store = useMqttDataStore()

// 访问比赛阶段
store.gameStage // CurrentStage 枚举
store.gameStageName // 阶段名称
store.remainingTime // 剩余时间

// 访问机器人
const robot = store.getRobot('red', 1)
console.log(robot?.hp, robot?.isAlive)
```

#### 新版本
```typescript
const store = useMqttDataStore()

// 访问比赛状态
store.gameStatus.currentStage // CurrentStage 枚举
store.gameStageName // 阶段名称
store.gameStatus.stageCountdownSec // 倒计时
store.gameStatus.stageElapsedSec // 已进行时间

// 访问机器人
const robot = store.getRobot(1) // 自动判断队伍
console.log(robot?.currentHealth, robot?.isAlive, robot?.level)
```

### 计算属性变更

#### 旧版本
```typescript
store.redTotalHp  // 红队总血量
store.blueTotalHp // 蓝队总血量
```

#### 新版本
```typescript
store.redTotalHealth // 红队总血量
store.blueTotalHealth // 蓝队总血量
store.redHealthPercentage // 红队血量百分比
store.blueHealthPercentage // 蓝队血量百分比
```

### 消息处理变更

#### 旧版本
```typescript
// 自动解析消息
store.handleMessage(topic, payload)

// Store 内部调用 parseMqttMessage()
const { type, data } = parseMqttMessage(topic, payload)
```

#### 新版本
```typescript
// 需要外部先解析消息
import { parseIncomingMessage } from '@/utils/mqtt_protocol'

const { type, data } = parseIncomingMessage(topic, payload)
store.handleMessage(topic, type, data)

// 或者在 MQTT 服务层处理
mqtt.on('message', (topic, payload) => {
  const { type, data } = parseIncomingMessage(topic, payload)
  store.handleMessage(topic, type, data)
})
```

## 🔄 迁移步骤

### 1. 更新导入

```typescript
// 旧版本
import { useMqttDataStore } from '@/store/modules/mqtt_data'
import { CurrentStage, type RobotStatus } from '@/utils/mqtt_protocol'

// 新版本
import { useMqttDataStore } from '@/store/modules/mqtt_data'
import {
  CurrentStage,
  BaseStatus,
  type GameStatus,
  type GlobalUnitStatus,
  type RobotDynamicStatus
} from '@/utils/mqtt_protocol'
```

### 2. 更新状态访问

```typescript
// 旧版本
const gameStage = computed(() => store.gameStage)
const remainingTime = computed(() => store.remainingTime)
const redRobots = computed(() => store.redRobotList)

// 新版本
const gameStage = computed(() => store.gameStatus.currentStage)
const countdown = computed(() => store.gameStatus.stageCountdownSec)
const elapsedTime = computed(() => store.gameStatus.stageElapsedSec)
const redRobots = computed(() => store.redRobotList)
```

### 3. 更新机器人数据访问

```typescript
// 旧版本
const hero = store.getRobot('red', 1)
if (hero) {
  console.log(hero.hp, hero.x, hero.y)
}

// 新版本
const hero = store.getRobot(1) // 自动判断红/蓝队
if (hero) {
  console.log(
    hero.currentHealth,
    hero.maxHealth,
    hero.x,
    hero.y,
    hero.level,
    hero.moduleStatus
  )
}
```

### 4. 使用新增功能

```typescript
// 访问 Buff 系统
const buffs = store.activeBuffs
const buffCount = store.activeBuffCount

// 访问事件历史
const events = store.recentEvents // 最近 10 条
const allEvents = store.eventHistory // 所有事件

// 访问基地和前哨站
console.log(store.globalUnitStatus.baseHealth)
console.log(store.baseStatusName) // "无敌" / "正常" / "被击毁"
console.log(store.globalUnitStatus.outpostHealth)
console.log(store.outpostStatusName)

// 访问后勤数据
console.log(store.logisticsStatus.remainingEconomy)
console.log(store.logisticsStatus.techLevel)

// 访问特殊单位
if (store.sentinelStatus) {
  console.log('哨兵姿态:', store.sentinelStatus.postureId)
}
console.log('能量机关状态:', store.runeStatus.runeStatus)
console.log('空中支援状态:', store.airSupportStatus.airsupportStatus)

// 访问受伤统计
const injuryStat = store.getRobotInjuryStat(1)
if (injuryStat) {
  console.log('受伤次数:', injuryStat.injuryTimes)
}
```

## 🎯 典型使用场景

### 场景 1: Dashboard 显示比赛状态

```typescript
<script setup lang="ts">
import { computed } from 'vue'
import { useMqttDataStore } from '@/store/modules/mqtt_data'

const store = useMqttDataStore()

// 比赛阶段
const stageName = computed(() => store.gameStageName)
const isPlaying = computed(() => store.isGameRunning)
const countdown = computed(() => {
  const sec = store.gameStatus.stageCountdownSec
  const min = Math.floor(sec / 60)
  const s = sec % 60
  return `${min}:${s.toString().padStart(2, '0')}`
})

// 比分
const redScore = computed(() => store.gameStatus.redScore)
const blueScore = computed(() => store.gameStatus.blueScore)

// 基地状态
const baseHealth = computed(() => store.globalUnitStatus.baseHealth)
const baseStatus = computed(() => store.baseStatusName)
</script>

<template>
  <div class="game-status">
    <div>{{ stageName }}</div>
    <div>{{ countdown }}</div>
    <div>{{ redScore }} : {{ blueScore }}</div>
    <div>基地: {{ baseHealth }} HP - {{ baseStatus }}</div>
  </div>
</template>
```

### 场景 2: 机器人列表显示

```typescript
<script setup lang="ts">
import { computed } from 'vue'
import { useMqttDataStore } from '@/store/modules/mqtt_data'

const store = useMqttDataStore()

const redRobots = computed(() => store.redRobotList)
const blueRobots = computed(() => store.blueRobotList)

// 血量百分比
const redHpPercent = computed(() => store.redHealthPercentage)
const blueHpPercent = computed(() => store.blueHealthPercentage)

// 存活数量
const aliveRed = computed(() => store.aliveRedCount)
const aliveBlue = computed(() => store.aliveBlueCount)
</script>

<template>
  <div class="robots">
    <div class="team red">
      <h3>红队 ({{ aliveRed }}/7)</h3>
      <div class="hp-bar" :style="{ width: redHpPercent + '%' }"></div>
      <div v-for="robot in redRobots" :key="robot.robotId" class="robot">
        <span>{{ robot.robotId }}</span>
        <span>Lv.{{ robot.level }}</span>
        <span>{{ robot.currentHealth }}/{{ robot.maxHealth }}</span>
        <span v-if="!robot.isAlive">💀</span>
      </div>
    </div>
    
    <div class="team blue">
      <h3>蓝队 ({{ aliveBlue }}/7)</h3>
      <div class="hp-bar" :style="{ width: blueHpPercent + '%' }"></div>
      <div v-for="robot in blueRobots" :key="robot.robotId" class="robot">
        <span>{{ robot.robotId }}</span>
        <span>Lv.{{ robot.level }}</span>
        <span>{{ robot.currentHealth }}/{{ robot.maxHealth }}</span>
        <span v-if="!robot.isAlive">💀</span>
      </div>
    </div>
  </div>
</template>
```

### 场景 3: 事件日志显示

```typescript
<script setup lang="ts">
import { computed } from 'vue'
import { useMqttDataStore } from '@/store/modules/mqtt_data'
import { EventId } from '@/utils/mqtt_protocol'

const store = useMqttDataStore()

const recentEvents = computed(() => store.recentEvents)

function getEventName(eventId: EventId): string {
  return EventId[eventId]
}
</script>

<template>
  <div class="event-log">
    <h3>事件日志</h3>
    <div v-for="event in recentEvents" :key="event.eventId" class="event">
      <span>{{ getEventName(event.eventId) }}</span>
      <span>{{ event.param }}</span>
    </div>
  </div>
</template>
```

### 场景 4: Buff 显示

```typescript
<script setup lang="ts">
import { computed } from 'vue'
import { useMqttDataStore } from '@/store/modules/mqtt_data'
import { BuffType } from '@/utils/mqtt_protocol'

const store = useMqttDataStore()

const buffs = computed(() => store.activeBuffs)

function getBuffName(buffType: BuffType): string {
  const names = {
    [BuffType.DEFENSE]: '防御增强',
    [BuffType.ATTACK]: '攻击增强',
    [BuffType.HEAT_COOL]: '枪口冷却',
    [BuffType.REVIVE]: '复活',
    [BuffType.SUPPLY]: '补给'
  }
  return names[buffType] || '未知'
}
</script>

<template>
  <div class="buffs">
    <div v-for="buff in buffs" :key="`${buff.robotId}-${buff.buffType}`" class="buff">
      <span>机器人 {{ buff.robotId }}</span>
      <span>{{ getBuffName(buff.buffType) }}</span>
      <span>剩余 {{ buff.buffLeftTime }}s</span>
    </div>
  </div>
</template>
```

## ⚠️ 注意事项

1. **消息处理**: 新版本需要外部先调用 `parseIncomingMessage()` 解析 topic 和 payload
2. **机器人 ID 规则**: 1-7 为红队，101-107 为蓝队（自动判断）
3. **连接状态**: 调用 `setConnectionStatus(true)` 会自动启动 MPS 统计定时器
4. **Buff 更新**: Buff 时间会每秒递减（由定时器处理）
5. **数据清理**: 调用 `clearAll()` 会重置所有数据到初始状态

## 📚 完整 API 参考

### 状态

- `gameStatus` - 比赛全局状态
- `globalUnitStatus` - 全局单位状态
- `logisticsStatus` - 后勤状态
- `specialMechanisms` - 特殊机制
- `redRobots` / `blueRobots` - 机器人数据 Map
- `injuryStats` - 受伤统计 Map
- `respawnStatus` - 复活状态 Map
- `activeBuffs` - 激活的 Buff 列表
- `penaltyInfo` - 判罚信息
- `radarDetections` - 雷达检测
- `sentinelStatus` - 哨兵状态
- `runeStatus` - 能量机关状态
- `airSupportStatus` - 空中支援状态
- `eventHistory` - 事件历史
- `messageHistory` - 消息历史
- `connectionStats` - 连接统计

### 计算属性

- `gameStageName` - 比赛阶段名称
- `isGameRunning` - 是否比赛中
- `baseStatusName` - 基地状态名称
- `outpostStatusName` - 前哨站状态名称
- `redRobotList` / `blueRobotList` - 机器人列表
- `allRobots` - 所有机器人列表
- `aliveRedCount` / `aliveBlueCount` - 存活数量
- `redTotalHealth` / `blueTotalHealth` - 总血量
- `redHealthPercentage` / `blueHealthPercentage` - 血量百分比
- `activeBuffCount` - Buff 数量
- `recentEvents` - 最近事件

### 方法

- `handleMessage(topic, type, data)` - 处理消息
- `getRobot(robotId)` - 获取机器人数据
- `getRobotInjuryStat(robotId)` - 获取受伤统计
- `getRobotRespawnStatus(robotId)` - 获取复活状态
- `clearAll()` - 清空所有数据
- `setConnectionStatus(connected)` - 设置连接状态
- `startMpsCounter()` - 启动 MPS 统计
- `stopMpsCounter()` - 停止 MPS 统计

## 🔗 相关文档

- [MQTT 协议更新指南](./MQTT_PROTOCOL_UPDATE_GUIDE.md)
- [messages.proto](../src/main/proto/messages.proto)
- [mqtt-protocol.ts](../src/main/mqtt-protocol.ts)

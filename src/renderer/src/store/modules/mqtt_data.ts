/**
 * MQTT 数据 Pinia Store
 * 基于 RoboMaster 2026 完整协议 (messages.proto V1.0.0)
 * 管理所有通过 MQTT 接收的比赛数据
 */

import { defineStore } from 'pinia'
import { ref, computed, reactive } from 'vue'
import {
  // 枚举和常量
  CurrentStage,
  BaseStatus,
  OutpostStatus,
  EventId,
  BuffType,
  PenaltyType,
  SentinelPosture,
  RuneStatus,
  AirSupportStatus,
  // 消息类型
  type GameStatus,
  type GlobalUnitStatus,
  type GlobalLogisticsStatus,
  type GlobalSpecialMechanism,
  type Event,
  type RobotStaticStatus,
  type RobotDynamicStatus,
  type RobotModuleStatus,
  type RobotPosition,
  type RobotInjuryStat,
  type RobotRespawnStatus,
  type Buff,
  type PenaltyInfo,
  type RaderInfoToClient,
  type SentinelStatusSync,
  type RuneStatusSync,
  type AirSupportStatusSync,
  type CustomByteBlock,
  type MessageType,
  // 辅助函数
  getCurrentStageName,
  getBaseStatusName,
  getOutpostStatusName
} from '../../utils/mqtt_protocol'

// ==================== 常量定义 ====================

/** 最大保留的历史消息数 */
const MAX_MESSAGE_HISTORY = 200

/** 最大保留的事件数 */
const MAX_EVENT_HISTORY = 100

/** 机器人数量（每队） */
const ROBOTS_PER_TEAM = 7

/** 机器人类型名称到 ID 的映射表 */
const ROBOT_TYPE_TO_ID: Record<string, number> = {
  '红方1号英雄': 1,
  '蓝方1号英雄': 101,
  '红方3号步兵': 3,
  '蓝方3号步兵': 103,
  '红方4号步兵': 4,
  '蓝方4号步兵': 104,
  '红方5号步兵': 5,
  '蓝方5号步兵': 105,
  '红方2号工程': 2,
  '蓝方2号工程': 102,
  '红方6号无人机': 6,
  '蓝方6号无人机': 106,
  '红方7号哨兵': 7,
  '蓝方7号哨兵': 107,
  '红方雷达站': 9,
  '蓝方雷达站': 109
}

// ==================== 类型定义 ====================

/**
 * 完整的机器人数据（合并静态+动态+位置+模块）
 */
interface RobotData {
  // 静态属性（由 RobotStaticStatus 消息提供）
  robotId: number
  robotType: number
  team: 'red' | 'blue'
  connectionState: number // 连接状态(0=未连接, 1=连接)
  fieldState: number // 上场状态(0=已上场,1=未上场)
  performanceSystemShooter: number // 性能体系-发射机构
  performanceSystemChassis: number // 性能体系-底盘
  
  // 动态状态
  currentHealth: number
  maxHealth: number // 由服务器提供
  currentHeat: number
  maxHeat: number // 由服务器提供
  heatCooldownRate: number // 热量冷却速率(每秒) - 由服务器提供
  currentChassisEnergy: number
  maxChassisEnergy: number // 由服务器提供
  currentBufferEnergy: number
  maxBufferEnergy: number // 由服务器提供
  maxPower: number // 最大功率 - 由服务器提供
  remainingAmmo: number
  level: number // 当前等级 - 由服务器提供
  currentExperience: number
  
  // 位置
  x: number
  y: number
  z: number
  yaw: number
  
  // 模块状态
  moduleStatus: RobotModuleStatus | null
  
  // 其他状态
  isAlive: boolean
  isPendingRespawn: boolean
  isOutOfCombat: boolean
  
  // 时间戳
  lastUpdate: number
}

/**
 * 消息历史记录
 */
interface MessageHistoryItem {
  id: number
  topic: string
  type: MessageType
  timestamp: number
  data: unknown
}

/**
 * 连接状态
 */
interface ConnectionStats {
  isConnected: boolean
  totalMessages: number
  messagesPerSecond: number
  lastMessageTime: number
  reconnectCount: number
}

// ==================== Store 定义 ====================

export const useMqttDataStore = defineStore('mqttData', () => {
  // ==================== 比赛状态 ====================

  /** 比赛全局状态 */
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

  /** 全局单位状态 */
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

  /** 后勤状态 */
  const logisticsStatus = ref<GlobalLogisticsStatus>({
    remainingEconomy: 0,
    totalEconomyObtained: BigInt(0),
    techLevel: 0,
    encryptionLevel: 0
  })

  /** 特殊机制 */
  const specialMechanisms = ref<GlobalSpecialMechanism>({
    mechanismId: [],
    mechanismTimeSec: []
  })

  // ==================== 机器人数据 ====================

  /** 红队机器人数据 Map (robotId -> RobotData) */
  const redRobots = reactive<Map<number, RobotData>>(new Map())

  /** 蓝队机器人数据 Map (robotId -> RobotData) */
  const blueRobots = reactive<Map<number, RobotData>>(new Map())

  /** 机器人受伤统计 Map (robotId -> RobotInjuryStat) */
  const injuryStats = reactive<Map<number, RobotInjuryStat>>(new Map())

  /** 机器人复活状态 Map (robotId -> RobotRespawnStatus) */
  const respawnStatus = reactive<Map<number, RobotRespawnStatus>>(new Map())

  /** 当前选中的机器人类型名称 */
  const currentRobotType = ref<string>('')

  /** 当前选中机器人的 ID */
  const currentRobotId = computed(() => {
    if (!currentRobotType.value) return 0
    return ROBOT_TYPE_TO_ID[currentRobotType.value] || 0
  })

  /**
   * 初始化当前选中机器人的数据槽位
   * 
   * MQTT 协议说明：
   * - MQTT 传输的机器人数据本身不包含 ID
   * - ID 由用户选择的机器人类型决定（事先约定）
   * - 切换机器人类型时，清除旧数据，初始化新的数据槽位
   */
  function initializeCurrentRobot(robotTypeName: string): void {
    const robotId = ROBOT_TYPE_TO_ID[robotTypeName]
    if (!robotId) {
      console.warn(`[MQTT Store] 未知的机器人类型: ${robotTypeName}`)
      return
    }

    const team = robotId < 100 ? 'red' : 'blue'
    const robotMap = team === 'red' ? redRobots : blueRobots

    // 清除同队伍的其他机器人数据（因为只关注当前选中的机器人）
    if (team === 'red') {
      redRobots.clear()
      // 清除旧的统计数据
      for (let i = 1; i <= 7; i++) {
        injuryStats.delete(i)
        respawnStatus.delete(i)
      }
    } else {
      blueRobots.clear()
      // 清除旧的统计数据
      for (let i = 101; i <= 107; i++) {
        injuryStats.delete(i)
        respawnStatus.delete(i)
      }
    }

    // 初始化当前机器人的数据槽位
    robotMap.set(robotId, {
      robotId,
      robotType: 0,
      team,
      // 连接和状态信息（等待服务器同步）
      connectionState: 0,
      fieldState: 1,
      performanceSystemShooter: 0,
      performanceSystemChassis: 0,
      // 动态状态
      currentHealth: 0,
      maxHealth: 600, // 服务器会更新
      currentHeat: 0,
      maxHeat: 240, // 服务器会更新
      heatCooldownRate: 10, // 服务器会更新
      currentChassisEnergy: 0,
      maxChassisEnergy: 150, // 服务器会更新
      currentBufferEnergy: 0,
      maxBufferEnergy: 60, // 服务器会更新
      maxPower: 45, // 服务器会更新
      remainingAmmo: 0,
      level: 1, // 服务器会更新
      currentExperience: 0,
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
      moduleStatus: {
        powerManager: 0,
        rfid: 0,
        lightStrip: 0,
        smallShooter: 0,
        bigShooter: 0,
        uwb: 0,
        armor: 0,
        videoTransmission: 0,
        capacitor: 0,
        mainController: 0
      },
      isAlive: false,
      isPendingRespawn: false,
      isOutOfCombat: false,
      lastUpdate: Date.now()
    })

    // 初始化受伤统计
    injuryStats.set(robotId, {
      totalDamage: 0,
      collisionDamage: 0,
      smallProjectileDamage: 0,
      largeProjectileDamage: 0,
      dartSplashDamage: 0,
      moduleOfflineDamage: 0,
      wifiOfflineDamage: 0,
      penaltyDamage: 0,
      serverKillDamage: 0,
      killerId: 0
    })

    // 初始化复活状态
    respawnStatus.set(robotId, {
      isPendingRespawn: false,
      totalRespawnProgress: 0,
      currentRespawnProgress: 0,
      canFreeRespawn: false,
      goldCostForRespawn: 0,
      canPayForRespawn: false
    })

    console.log(`[MQTT Store] 已切换到机器人: ${robotTypeName} (ID: ${robotId})`)
  }

  /**
   * 更新当前选中的机器人类型
   * 会清除旧数据并初始化新的数据槽位
   */
  function updateCurrentRobotType(robotTypeName: string): void {
    if (currentRobotType.value === robotTypeName) return
    
    currentRobotType.value = robotTypeName
    initializeCurrentRobot(robotTypeName)
    console.log(`[MQTT Store] 切换机器人类型: ${robotTypeName}`)
  }

  // 不自动初始化，等待 Dashboard 传递当前选中的机器人类型
  // 这样避免初始化不需要的数据

  /** 自定义数据 Map (robotId -> parsedData) */
  const customData = reactive<Map<number, any>>(new Map())

  // ==================== Buff 和判罚 ====================

  /** 当前激活的 Buff 列表 */
  const activeBuffs = ref<Buff[]>([])

  /** 判罚信息 */
  const penaltyInfo = ref<PenaltyInfo | null>(null)

  // ==================== 雷达和地图 ====================

  /** 雷达检测到的敌方机器人位置 */
  const radarDetections = ref<RaderInfoToClient[]>([])

  // ==================== 特殊单位状态 ====================

  /** 哨兵状态 */
  const sentinelStatus = ref<SentinelStatusSync | null>(null)

  /** 能量机关状态 */
  const runeStatus = ref<RuneStatusSync>({
    runeStatus: RuneStatus.NOT_ACTIVATED,
    activatedArms: 0,
    averageRings: 0
  })

  /** 空中支援状态 */
  const airSupportStatus = ref<AirSupportStatusSync>({
    airsupportStatus: AirSupportStatus.NOT_IN_PROGRESS,
    leftTime: 0,
    costCoins: 0
  })

  // ==================== 事件和消息 ====================

  /** 事件历史 */
  const eventHistory = ref<Event[]>([])

  /** 消息历史 */
  const messageHistory = ref<MessageHistoryItem[]>([])

  /** 消息计数器 */
  let messageIdCounter = 0

  // ==================== 连接状态 ====================

  /** 连接统计 */
  const connectionStats = ref<ConnectionStats>({
    isConnected: false,
    totalMessages: 0,
    messagesPerSecond: 0,
    lastMessageTime: 0,
    reconnectCount: 0
  })

  /** 每秒消息计数 */
  let messagesThisSecond = 0

  /** MPS 统计定时器 */
  let mpsTimer: ReturnType<typeof setInterval> | null = null

  // ==================== 计算属性 ====================

  /** 比赛阶段名称 */
  const gameStageName = computed(() => getCurrentStageName(gameStatus.value.currentStage))

  /** 比赛是否进行中 */
  const isGameRunning = computed(() => gameStatus.value.currentStage === CurrentStage.FIGHTING)

  /** 基地状态名称 */
  const baseStatusName = computed(() => getBaseStatusName(globalUnitStatus.value.baseStatus))

  /** 前哨站状态名称 */
  const outpostStatusName = computed(() =>
    getOutpostStatusName(globalUnitStatus.value.outpostStatus)
  )

  /** 红队机器人列表 */
  const redRobotList = computed(() => Array.from(redRobots.values()))

  /** 蓝队机器人列表 */
  const blueRobotList = computed(() => Array.from(blueRobots.values()))

  /** 所有机器人列表 */
  const allRobots = computed(() => [...redRobotList.value, ...blueRobotList.value])

  /** 存活的红队机器人数量 */
  const aliveRedCount = computed(() => redRobotList.value.filter((r) => r.isAlive).length)

  /** 存活的蓝队机器人数量 */
  const aliveBlueCount = computed(() => blueRobotList.value.filter((r) => r.isAlive).length)

  /** 红队总血量 */
  const redTotalHealth = computed(() =>
    redRobotList.value.reduce((sum, r) => sum + r.currentHealth, 0)
  )

  /** 蓝队总血量 */
  const blueTotalHealth = computed(() =>
    blueRobotList.value.reduce((sum, r) => sum + r.currentHealth, 0)
  )

  /** 红队总血量百分比 */
  const redHealthPercentage = computed(() => {
    const maxHealth = redRobotList.value.reduce((sum, r) => sum + r.maxHealth, 0)
    return maxHealth > 0 ? (redTotalHealth.value / maxHealth) * 100 : 0
  })

  /** 蓝队总血量百分比 */
  const blueHealthPercentage = computed(() => {
    const maxHealth = blueRobotList.value.reduce((sum, r) => sum + r.maxHealth, 0)
    return maxHealth > 0 ? (blueTotalHealth.value / maxHealth) * 100 : 0
  })

  /** 当前激活的 Buff 数量 */
  const activeBuffCount = computed(() => activeBuffs.value.length)

  /** 最近的事件 */
  const recentEvents = computed(() => eventHistory.value.slice(0, 10))

  // ==================== 辅助函数 ====================

  /**
   * 获取或创建机器人数据
   */
  function getOrCreateRobot(robotId: number, team: 'red' | 'blue'): RobotData {
    const robotMap = team === 'red' ? redRobots : blueRobots
    let robot = robotMap.get(robotId)

    if (!robot) {
      robot = {
        robotId,
        robotType: 0,
        team,
        // 连接和状态信息（等待服务器同步）
        connectionState: 0,
        fieldState: 1,
        performanceSystemShooter: 0,
        performanceSystemChassis: 0,
        // 动态状态（默认值）
        currentHealth: 0,
        maxHealth: 600, // 服务器会更新
        currentHeat: 0,
        maxHeat: 240, // 服务器会更新
        heatCooldownRate: 10, // 服务器会更新
        currentChassisEnergy: 0,
        maxChassisEnergy: 150, // 服务器会更新
        currentBufferEnergy: 0,
        maxBufferEnergy: 60, // 服务器会更新
        maxPower: 45, // 服务器会更新
        remainingAmmo: 0,
        level: 1, // 服务器会更新
        currentExperience: 0,
        // 位置
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        // 模块状态
        moduleStatus: null,
        // 其他状态
        isAlive: false,
        isPendingRespawn: false,
        isOutOfCombat: false,
        lastUpdate: Date.now()
      }
      robotMap.set(robotId, robot)
    }

    return robot
  }

  /**
   * 根据机器人 ID 判断队伍
   */
  function getRobotTeam(robotId: number): 'red' | 'blue' {
    // RoboMaster 规则: 1-7 红队, 101-107 蓝队
    return robotId < 100 ? 'red' : 'blue'
  }

  // ==================== 消息处理方法 ====================

  /**
   * 更新比赛状态
   */
  function updateGameStatus(status: GameStatus): void {
    gameStatus.value = status
    console.log('[MQTT] 比赛状态更新:', gameStageName.value, status)
  }

  /**
   * 更新全局单位状态
   */
  function updateGlobalUnitStatus(status: GlobalUnitStatus): void {
    globalUnitStatus.value = status

    // 同步机器人血量到机器人数据
    status.robotHealth.forEach((hp, index) => {
      const robotId = index < ROBOTS_PER_TEAM ? index + 1 : index - ROBOTS_PER_TEAM + 101
      const team = getRobotTeam(robotId)
      const robot = getOrCreateRobot(robotId, team)
      robot.currentHealth = hp
      robot.isAlive = hp > 0
    })

    console.log('[MQTT] 全局单位状态更新:', status)
  }

  /**
   * 更新后勤状态
   */
  function updateLogisticsStatus(status: GlobalLogisticsStatus): void {
    logisticsStatus.value = status
    console.log('[MQTT] 后勤状态更新:', status)
  }

  /**
   * 更新特殊机制
   */
  function updateSpecialMechanisms(mechanisms: GlobalSpecialMechanism): void {
    specialMechanisms.value = mechanisms
    console.log('[MQTT] 特殊机制更新:', mechanisms)
  }

  /**
   * 添加事件
   */
  function addEvent(event: Event): void {
    eventHistory.value.unshift(event)
    if (eventHistory.value.length > MAX_EVENT_HISTORY) {
      eventHistory.value.pop()
    }
    console.log('[MQTT] 事件:', EventId[event.eventId], event.param)
  }

  /**
   * 更新机器人静态状态
   * 注意：机器人 ID 由服务器在此消息中提供，所有静态属性均由服务器同步
   */
  function updateRobotStaticStatus(status: RobotStaticStatus): void {
    const team = getRobotTeam(status.robotId)
    const robot = getOrCreateRobot(status.robotId, team)

    // 连接和状态信息（服务器提供）
    robot.connectionState = status.connectionState
    robot.fieldState = status.fieldState
    robot.isAlive = status.aliveState === 1

    // 机器人基本信息（服务器提供）
    robot.robotType = status.robotType
    robot.level = status.level

    // 性能体系（服务器提供）
    robot.performanceSystemShooter = status.performanceSystemShooter
    robot.performanceSystemChassis = status.performanceSystemChassis

    // 最大值配置（服务器提供，不再从配置文件读取）
    robot.maxHealth = status.maxHealth
    robot.maxHeat = status.maxHeat
    robot.heatCooldownRate = status.heatCooldownRate
    robot.maxPower = status.maxPower
    robot.maxBufferEnergy = status.maxBufferEnergy
    robot.maxChassisEnergy = status.maxChassisEnergy

    robot.lastUpdate = Date.now()

    console.log('[MQTT] 机器人静态状态更新 (ID:', status.robotId, ', 类型:', status.robotType, ', 等级:', status.level, ')')
  }

  /**
   * 更新机器人动态状态
   */
  function updateRobotDynamicStatus(status: RobotDynamicStatus, robotId: number): void {
    const team = getRobotTeam(robotId)
    const robot = getOrCreateRobot(robotId, team)

    robot.currentHealth = status.currentHealth
    robot.currentHeat = status.currentHeat
    robot.currentChassisEnergy = status.currentChassisEnergy
    robot.currentBufferEnergy = status.currentBufferEnergy
    robot.remainingAmmo = status.remainingAmmo
    robot.currentExperience = status.currentExperience
    robot.isOutOfCombat = status.isOutOfCombat
    robot.lastUpdate = Date.now()
  }

  /**
   * 更新机器人位置
   */
  function updateRobotPosition(position: RobotPosition, robotId: number): void {
    const team = getRobotTeam(robotId)
    const robot = getOrCreateRobot(robotId, team)

    robot.x = position.x
    robot.y = position.y
    robot.z = position.z
    robot.yaw = position.yaw
    robot.lastUpdate = Date.now()
  }

  /**
   * 更新机器人模块状态
   */
  function updateRobotModuleStatus(status: RobotModuleStatus, robotId: number): void {
    const team = getRobotTeam(robotId)
    const robot = getOrCreateRobot(robotId, team)

    robot.moduleStatus = status
    robot.lastUpdate = Date.now()
  }

  /**
   * 更新机器人受伤统计
   */
  function updateRobotInjuryStat(stat: RobotInjuryStat, robotId: number): void {
    injuryStats.set(robotId, stat)
    console.log('[MQTT] 机器人受伤统计:', robotId, stat)
  }

  /**
   * 更新机器人复活状态
   */
  function updateRobotRespawnStatus(status: RobotRespawnStatus, robotId: number): void {
    const team = getRobotTeam(robotId)
    const robot = getOrCreateRobot(robotId, team)

    robot.isPendingRespawn = status.isPendingRespawn
    respawnStatus.set(robotId, status)
  }

  /**
   * 添加或更新 Buff
   */
  function updateBuff(buff: Buff): void {
    // 查找是否已存在相同机器人和类型的 Buff
    const existingIndex = activeBuffs.value.findIndex(
      (b) => b.robotId === buff.robotId && b.buffType === buff.buffType
    )

    if (existingIndex >= 0) {
      // 更新现有 Buff
      activeBuffs.value[existingIndex] = buff
    } else {
      // 添加新 Buff
      activeBuffs.value.push(buff)
    }

    // 移除时间为 0 的 Buff
    activeBuffs.value = activeBuffs.value.filter((b) => b.buffLeftTime > 0)

    console.log('[MQTT] Buff 更新:', BuffType[buff.buffType], buff)
  }

  /**
   * 更新判罚信息
   */
  function updatePenaltyInfo(penalty: PenaltyInfo): void {
    penaltyInfo.value = penalty
    console.log('[MQTT] 判罚:', PenaltyType[penalty.penaltyType], penalty)
  }

  /**
   * 更新雷达数据
   */
  function updateRadarData(data: RaderInfoToClient): void {
    // 查找是否已存在该机器人的雷达数据
    const existingIndex = radarDetections.value.findIndex(
      (r) => r.targetRobotId === data.targetRobotId
    )

    if (existingIndex >= 0) {
      radarDetections.value[existingIndex] = data
    } else {
      radarDetections.value.push(data)
    }
  }

  /**
   * 更新哨兵状态
   */
  function updateSentinelStatus(status: SentinelStatusSync): void {
    sentinelStatus.value = status
    console.log('[MQTT] 哨兵状态:', SentinelPosture[status.postureId], status)
  }

  /**
   * 更新能量机关状态
   */
  function updateRuneStatus(status: RuneStatusSync): void {
    runeStatus.value = status
    console.log('[MQTT] 能量机关状态:', RuneStatus[status.runeStatus], status)
  }

  /**
   * 更新空中支援状态
   */
  function updateAirSupportStatus(status: AirSupportStatusSync): void {
    airSupportStatus.value = status
    console.log('[MQTT] 空中支援状态:', AirSupportStatus[status.airsupportStatus], status)
  }

  /** 机器人配置缓存 */
  let robotConfigCache: any = null

  /** 当前加载的 Proto 配置 */
  let currentProtoConfig: { robotName: string; robotType: string; protoPath: string } | null = null

  /**
   * 预加载机器人 Proto 配置
   * @param robotName 机器人名称（如 "蓝方3号步兵"）
   */
  async function loadRobotProtoConfig(robotName: string): Promise<void> {
    console.log(`[MQTT] 开始加载机器人 Proto 配置: "${robotName}"`)

    // 1. 获取配置
    if (!robotConfigCache) {
      try {
        robotConfigCache = await window.api.getRobotConfig()
      } catch (e) {
        console.error('[MQTT] 获取机器人配置失败:', e)
        return
      }
    }

    if (!robotConfigCache) {
      console.error('[MQTT] 机器人配置缓存为空')
      return
    }

    // 2. 查找机器人映射
    const mapping = robotConfigCache.robotMappings[robotName]
    if (!mapping) {
      console.warn(`[MQTT] 未找到机器人 "${robotName}" 的配置映射`)
      currentProtoConfig = null
      return
    }

    const robotType = mapping.type

    // 3. 获取 Proto 路径
    const typeConfig = robotConfigCache.robotTypes[robotType]
    if (!typeConfig || !typeConfig.customDataProto) {
      console.warn(`[MQTT] 机器人类型 "${robotType}" 没有配置 customDataProto`)
      currentProtoConfig = null
      return
    }

    // 4. 保存配置
    currentProtoConfig = {
      robotName,
      robotType,
      protoPath: typeConfig.customDataProto
    }

    console.log(
      `[MQTT] Proto 配置加载成功: 机器人="${robotName}", 类型="${robotType}", 文件="${typeConfig.customDataProto}"`
    )
  }

  /**
   * 处理自定义数据块
   */
  async function handleCustomByteBlock(data: CustomByteBlock, robotId: number): Promise<void> {
    // data.data 可能是数组（bytes: Array）或 Uint8Array
    const rawData = data.data
    const dataLength = Array.isArray(rawData) ? rawData.length : rawData?.length ?? 0
    console.log(`[MQTT] 收到 CustomByteBlock: Robot ID=${robotId}, 数据长度=${dataLength}, 类型=${typeof rawData}, isArray=${Array.isArray(rawData)}`)

    // 检查是否已加载 Proto 配置
    if (!currentProtoConfig) {
      console.warn('[MQTT] 未加载 Proto 配置，请先选择机器人')
      return
    }

    if (dataLength === 0) {
      console.warn('[MQTT] CustomByteBlock 数据为空')
      return
    }

    console.log(
      `[MQTT] 使用预加载的 Proto 配置: 机器人="${currentProtoConfig.robotName}", 类型="${currentProtoConfig.robotType}", 文件="${currentProtoConfig.protoPath}"`
    )

    // 解析数据 - 确保转换为 Uint8Array
    try {
      const buffer = Array.isArray(rawData) ? new Uint8Array(rawData) : rawData
      const parsed = await window.api.parseCustomData(currentProtoConfig.protoPath, buffer)

      // 更新状态
      customData.set(robotId, parsed)
      console.log(`[MQTT] CustomByteBlock 解析成功:`, parsed)
    } catch (e) {
      console.error(
        `[MQTT] 解析自定义数据失败 (Robot ${robotId}, Type ${currentProtoConfig.robotType}):`,
        e
      )
    }
  }

  /**
   * 通用消息处理
   */
  function handleMessage(topic: string, type: MessageType, data: unknown): void {
    console.log(`[MQTT Store] 收到消息: topic=${topic}, type=${type}`)
    
    // 更新统计
    connectionStats.value.totalMessages++
    connectionStats.value.lastMessageTime = Date.now()
    messagesThisSecond++

    // 添加到历史
    messageHistory.value.unshift({
      id: ++messageIdCounter,
      topic,
      type,
      timestamp: Date.now(),
      data
    })

    if (messageHistory.value.length > MAX_MESSAGE_HISTORY) {
      messageHistory.value.pop()
    }

    // 根据类型分发处理
    switch (type) {
      case 'game_status':
        updateGameStatus(data as GameStatus)
        break
      case 'global_unit_status':
        updateGlobalUnitStatus(data as GlobalUnitStatus)
        break
      case 'global_logistics_status':
        updateLogisticsStatus(data as GlobalLogisticsStatus)
        break
      case 'global_special_mechanism':
        updateSpecialMechanisms(data as GlobalSpecialMechanism)
        break
      case 'event':
        addEvent(data as Event)
        break
      case 'robot_static_status':
        updateRobotStaticStatus(data as RobotStaticStatus)
        break
      case 'robot_dynamic_status':
        // 需要从 topic 中提取 robotId
        updateRobotDynamicStatus(data as RobotDynamicStatus, extractRobotIdFromTopic(topic))
        break
      case 'robot_position':
        updateRobotPosition(data as RobotPosition, extractRobotIdFromTopic(topic))
        break
      case 'custom_byte_block': {
        // CustomByteBlock topic 可能不包含 robot ID（例如：'CustomByteBlock'）
        // 优先从 topic 提取，如果提取失败则使用默认 ID
        const robotId = extractRobotIdFromTopic(topic) || 100
        handleCustomByteBlock(data as CustomByteBlock, robotId)
        break
      }
      case 'robot_module_status':
        updateRobotModuleStatus(data as RobotModuleStatus, extractRobotIdFromTopic(topic))
        break
      case 'robot_injury_stat':
        updateRobotInjuryStat(data as RobotInjuryStat, extractRobotIdFromTopic(topic))
        break
      case 'robot_respawn_status':
        updateRobotRespawnStatus(data as RobotRespawnStatus, extractRobotIdFromTopic(topic))
        break
      case 'buff':
        updateBuff(data as Buff)
        break
      case 'penalty_info':
        updatePenaltyInfo(data as PenaltyInfo)
        break
      case 'rader_info_to_client':
        updateRadarData(data as RaderInfoToClient)
        break
      case 'sentinel_status_sync':
        updateSentinelStatus(data as SentinelStatusSync)
        break
      case 'rune_status_sync':
        updateRuneStatus(data as RuneStatusSync)
        break
      case 'air_support_status_sync':
        updateAirSupportStatus(data as AirSupportStatusSync)
        break
      default:
        console.log('[MQTT] 未处理的消息类型:', type, topic)
    }
  }

  /**
   * 从 topic 中提取机器人 ID
   * 例如: "shark/robot/1/dynamic" -> 1
   */
  function extractRobotIdFromTopic(topic: string): number {
    const match = topic.match(/robot\/(\d+)/)
    return match ? parseInt(match[1]) : 0
  }

  // ==================== 工具方法 ====================

  /**
   * 获取指定机器人数据
   */
  function getRobot(robotId: number): RobotData | undefined {
    const team = getRobotTeam(robotId)
    const robotMap = team === 'red' ? redRobots : blueRobots
    return robotMap.get(robotId)
  }

  /**
   * 获取机器人受伤统计
   */
  function getRobotInjuryStat(robotId: number): RobotInjuryStat | undefined {
    return injuryStats.get(robotId)
  }

  /**
   * 获取机器人复活状态
   */
  function getRobotRespawnStatus(robotId: number): RobotRespawnStatus | undefined {
    return respawnStatus.get(robotId)
  }

  /**
   * 清空所有数据
   */
  function clearAll(): void {
    // 重置比赛状态
    gameStatus.value = {
      currentRound: 1,
      totalRounds: 3,
      redScore: 0,
      blueScore: 0,
      currentStage: CurrentStage.NOT_STARTED,
      stageCountdownSec: 0,
      stageElapsedSec: 0,
      isPaused: false
    }

    // 重置全局状态
    globalUnitStatus.value = {
      baseHealth: 5000,
      baseStatus: BaseStatus.INVINCIBLE,
      baseShield: 0,
      outpostHealth: 1500,
      outpostStatus: OutpostStatus.INVINCIBLE,
      robotHealth: [],
      robotBullets: [],
      totalDamageRed: 0,
      totalDamageBlue: 0
    }

    // 清空机器人数据
    redRobots.clear()
    blueRobots.clear()
    injuryStats.clear()
    respawnStatus.clear()

    // 清空其他数据
    activeBuffs.value = []
    penaltyInfo.value = null
    radarDetections.value = []
    eventHistory.value = []
    messageHistory.value = []

    // 重置连接状态
    connectionStats.value.totalMessages = 0
    connectionStats.value.messagesPerSecond = 0

    console.log('[MQTT] 已清空所有数据')
  }

  /**
   * 启动 MPS 统计
   */
  function startMpsCounter(): void {
    if (mpsTimer) return

    mpsTimer = setInterval(() => {
      connectionStats.value.messagesPerSecond = messagesThisSecond
      messagesThisSecond = 0

      // 更新 Buff 剩余时间（简单递减，实际应由服务器更新）
      activeBuffs.value = activeBuffs.value
        .map((buff) => ({
          ...buff,
          buffLeftTime: Math.max(0, buff.buffLeftTime - 1)
        }))
        .filter((buff) => buff.buffLeftTime > 0)
    }, 1000)
  }

  /**
   * 停止 MPS 统计
   */
  function stopMpsCounter(): void {
    if (mpsTimer) {
      clearInterval(mpsTimer)
      mpsTimer = null
    }
  }

  /**
   * 设置连接状态
   */
  function setConnectionStatus(connected: boolean): void {
    connectionStats.value.isConnected = connected
    if (connected) {
      startMpsCounter()
    } else {
      stopMpsCounter()
    }
  }

  // ==================== 返回 ====================

  return {
    // 比赛状态
    gameStatus,
    globalUnitStatus,
    logisticsStatus,
    specialMechanisms,

    // 机器人数据
    redRobots,
    blueRobots,
    injuryStats,
    respawnStatus,
    customData,

    // Buff 和判罚
    activeBuffs,
    penaltyInfo,

    // 雷达和地图
    radarDetections,

    // 特殊单位
    sentinelStatus,
    runeStatus,
    airSupportStatus,

    // 事件和消息
    eventHistory,
    messageHistory,

    // 连接状态
    connectionStats,

    // 计算属性
    gameStageName,
    isGameRunning,
    baseStatusName,
    outpostStatusName,
    redRobotList,
    blueRobotList,
    allRobots,
    aliveRedCount,
    aliveBlueCount,
    redTotalHealth,
    blueTotalHealth,
    redHealthPercentage,
    blueHealthPercentage,
    activeBuffCount,
    recentEvents,

    // 方法
    handleMessage,
    getRobot,
    getRobotInjuryStat,
    getRobotRespawnStatus,
    clearAll,
    setConnectionStatus,
    startMpsCounter,
    stopMpsCounter,
    loadRobotProtoConfig,
    updateCurrentRobotType,

    // 当前机器人状态
    currentRobotType,
    currentRobotId
  }
})

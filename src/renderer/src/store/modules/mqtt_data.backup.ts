/**
 * MQTT 数据 Pinia Store
 * 管理通过 MQTT 接收的雷达数据、机器人状态、检测结果等
 */

import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import {
  type RobotStatus,
  type Detection,
  type DetectionList,
  type RadarData,
  type ControlCommand,
  type Heartbeat,
  type MessageType,
  CurrentStage,
  parseMqttMessage,
  encodeControlCommand,
  encodeHeartbeat,
  createDefaultRadarData,
  getGameStageName,
  getRobotTypeName
} from '../../utils/mqtt_protocol'

// ==================== 常量定义 ====================

/** 最大保留的历史消息数 */
const MAX_MESSAGE_HISTORY = 100

/** 最大保留的检测结果数 */
const MAX_DETECTION_HISTORY = 50

/** 心跳超时时间 (毫秒) */
const HEARTBEAT_TIMEOUT = 5000

/** 机器人状态过期时间 (毫秒) */
const ROBOT_STATUS_EXPIRE = 3000

// ==================== 接口定义 ====================

/**
 * 消息历史记录
 */
interface MessageHistoryItem {
  id: number
  topic: string
  type: MessageType
  data: unknown
  timestamp: number
}

/**
 * 连接状态统计
 */
interface ConnectionStats {
  totalMessages: number
  messagesPerSecond: number
  lastHeartbeat: number
  latency: number
  isConnected: boolean
}

// ==================== Store 定义 ====================

export const useMqttDataStore = defineStore('mqttData', () => {
  // ==================== 雷达数据状态 ====================

  /** 当前雷达数据 */
  const radarData = ref<RadarData>(createDefaultRadarData())

  /** 红队机器人状态 Map (robotId -> RobotStatus) */
  const redRobots = ref<Map<number, RobotStatus>>(new Map())

  /** 蓝队机器人状态 Map (robotId -> RobotStatus) */
  const blueRobots = ref<Map<number, RobotStatus>>(new Map())

  /** 比赛阶段 */
  const gameStage = ref<CurrentStage>(CurrentStage.NOT_STARTED)

  /** 剩余时间 (秒) */
  const remainingTime = ref(0)

  /** 最后更新时间戳 */
  const lastRadarUpdate = ref(0)

  // ==================== 检测数据状态 ====================

  /** 当前帧检测结果 */
  const currentDetections = ref<Detection[]>([])

  /** 检测结果历史 */
  const detectionHistory = ref<DetectionList[]>([])

  /** 当前帧 ID */
  const currentFrameId = ref(0)

  /** 推理时间 (秒) */
  const inferenceTime = ref(0)

  /** 最后检测更新时间 */
  const lastDetectionUpdate = ref(0)

  // ==================== 通信状态 ====================

  /** 连接统计 */
  const connectionStats = ref<ConnectionStats>({
    totalMessages: 0,
    messagesPerSecond: 0,
    lastHeartbeat: 0,
    latency: 0,
    isConnected: false
  })

  /** 消息历史 */
  const messageHistory = ref<MessageHistoryItem[]>([])

  /** 消息计数器 */
  let messageIdCounter = 0

  /** 每秒消息计数 */
  let messagesThisSecond = 0

  /** MPS 统计定时器 */
  let mpsTimer: ReturnType<typeof setInterval> | null = null

  // ==================== 命令队列 ====================

  /** 待发送的控制命令 */
  const pendingCommands = ref<ControlCommand[]>([])

  /** 已发送的命令历史 */
  const sentCommands = ref<ControlCommand[]>([])

  // ==================== 计算属性 ====================

  /** 比赛阶段名称 */
  const gameStageName = computed(() => getGameStageName(gameStage.value))

  /** 比赛是否进行中 */
  const isGameRunning = computed(() => gameStage.value === CurrentStage.FIGHTING)

  /** 红队机器人列表 */
  const redRobotList = computed(() => Array.from(redRobots.value.values()))

  /** 蓝队机器人列表 */
  const blueRobotList = computed(() => Array.from(blueRobots.value.values()))

  /** 所有机器人列表 */
  const allRobots = computed(() => [...redRobotList.value, ...blueRobotList.value])

  /** 存活的红队机器人数量 */
  const aliveRedCount = computed(() => redRobotList.value.filter((r) => r.isAlive).length)

  /** 存活的蓝队机器人数量 */
  const aliveBlueCount = computed(() => blueRobotList.value.filter((r) => r.isAlive).length)

  /** 红队总血量 */
  const redTotalHp = computed(() => redRobotList.value.reduce((sum, r) => sum + r.hp, 0))

  /** 蓝队总血量 */
  const blueTotalHp = computed(() => blueRobotList.value.reduce((sum, r) => sum + r.hp, 0))

  /** 当前检测数量 */
  const detectionCount = computed(() => currentDetections.value.length)

  /** 红队检测数量 */
  const redDetectionCount = computed(
    () => currentDetections.value.filter((d) => d.team === 'red').length
  )

  /** 蓝队检测数量 */
  const blueDetectionCount = computed(
    () => currentDetections.value.filter((d) => d.team === 'blue').length
  )

  /** 数据是否过期 */
  const isDataStale = computed(() => {
    const now = Date.now()
    return now - lastRadarUpdate.value > ROBOT_STATUS_EXPIRE
  })

  /** 心跳是否超时 */
  const isHeartbeatTimeout = computed(() => {
    const now = Date.now()
    return now - connectionStats.value.lastHeartbeat > HEARTBEAT_TIMEOUT
  })

  // ==================== 动作方法 ====================

  /**
   * 处理收到的 MQTT 消息
   * @param topic 主题
   * @param payload 消息内容
   */
  function handleMessage(topic: string, payload: string | object): void {
    const { type, data } = parseMqttMessage(topic, payload)

    // 更新统计
    connectionStats.value.totalMessages++
    messagesThisSecond++

    // 添加到历史
    addMessageToHistory(topic, type, data)

    // 根据类型处理
    switch (type) {
      case 'robot_status':
        if (data) updateRobotStatus(data as RobotStatus)
        break
      case 'detection_list':
        if (data) updateDetections(data as DetectionList)
        break
      case 'radar_data':
        if (data) updateRadarData(data as RadarData)
        break
      case 'heartbeat':
        if (data) handleHeartbeat(data as Heartbeat)
        break
      default:
        console.log('[MQTT Store] 未知消息类型:', type, topic)
    }
  }

  /**
   * 更新单个机器人状态
   * @param status 机器人状态
   */
  function updateRobotStatus(status: RobotStatus): void {
    const robotMap = status.team === 'red' ? redRobots.value : blueRobots.value
    robotMap.set(status.robotId, status)
    lastRadarUpdate.value = Date.now()
  }

  /**
   * 更新检测结果
   * @param detectionList 检测列表
   */
  function updateDetections(detectionList: DetectionList): void {
    currentDetections.value = detectionList.detections
    currentFrameId.value = detectionList.frameId
    inferenceTime.value = detectionList.inferenceTime
    lastDetectionUpdate.value = Date.now()

    // 添加到历史
    detectionHistory.value.unshift(detectionList)
    if (detectionHistory.value.length > MAX_DETECTION_HISTORY) {
      detectionHistory.value.pop()
    }
  }

  /**
   * 更新雷达数据
   * @param data 雷达数据
   */
  function updateRadarData(data: RadarData): void {
    radarData.value = data
    gameStage.value = data.gameStage
    remainingTime.value = data.remainingTime
    lastRadarUpdate.value = data.timestamp

    // 更新所有机器人状态
    for (const robot of data.robots) {
      updateRobotStatus(robot)
    }
  }

  /**
   * 处理心跳消息
   * @param heartbeat 心跳消息
   */
  function handleHeartbeat(heartbeat: Heartbeat): void {
    const now = Date.now()
    connectionStats.value.latency = now - heartbeat.timestamp
    connectionStats.value.lastHeartbeat = now
    connectionStats.value.isConnected = true
  }

  /**
   * 添加消息到历史
   */
  function addMessageToHistory(topic: string, type: MessageType, data: unknown): void {
    messageHistory.value.unshift({
      id: ++messageIdCounter,
      topic,
      type,
      data,
      timestamp: Date.now()
    })

    if (messageHistory.value.length > MAX_MESSAGE_HISTORY) {
      messageHistory.value.pop()
    }
  }

  /**
   * 发送控制命令
   * @param command 控制命令
   */
  function sendCommand(command: ControlCommand): Record<string, unknown> {
    pendingCommands.value.push(command)
    return encodeControlCommand(command)
  }

  /**
   * 标记命令已发送
   * @param command 已发送的命令
   */
  function markCommandSent(command: ControlCommand): void {
    const index = pendingCommands.value.indexOf(command)
    if (index > -1) {
      pendingCommands.value.splice(index, 1)
      sentCommands.value.unshift(command)
      if (sentCommands.value.length > 50) {
        sentCommands.value.pop()
      }
    }
  }

  /**
   * 生成心跳消息
   * @param clientId 客户端 ID
   * @param version 版本号
   */
  function generateHeartbeat(clientId: string, version: string): Record<string, unknown> {
    return encodeHeartbeat({
      clientId,
      timestamp: Date.now(),
      version
    })
  }

  /**
   * 获取指定机器人状态
   * @param team 队伍
   * @param robotId 机器人 ID
   */
  function getRobot(team: 'red' | 'blue', robotId: number): RobotStatus | undefined {
    const robotMap = team === 'red' ? redRobots.value : blueRobots.value
    return robotMap.get(robotId)
  }

  /**
   * 获取机器人显示名称
   * @param team 队伍
   * @param robotId 机器人 ID
   */
  function getRobotDisplayName(team: 'red' | 'blue', robotId: number): string {
    const prefix = team === 'red' ? 'R' : 'B'
    const typeName = getRobotTypeName(robotId)
    return `${prefix}${robotId} ${typeName}`
  }

  /**
   * 清除检测结果
   */
  function clearDetections(): void {
    currentDetections.value = []
    detectionHistory.value = []
    currentFrameId.value = 0
    inferenceTime.value = 0
  }

  /**
   * 清除所有数据
   */
  function clearAll(): void {
    radarData.value = createDefaultRadarData()
    redRobots.value.clear()
    blueRobots.value.clear()
    gameStage.value = CurrentStage.NOT_STARTED
    remainingTime.value = 0
    lastRadarUpdate.value = 0

    clearDetections()

    connectionStats.value = {
      totalMessages: 0,
      messagesPerSecond: 0,
      lastHeartbeat: 0,
      latency: 0,
      isConnected: false
    }

    messageHistory.value = []
    pendingCommands.value = []
    sentCommands.value = []
  }

  /**
   * 启动 MPS 统计
   */
  function startMpsCounter(): void {
    if (mpsTimer) return

    mpsTimer = setInterval(() => {
      connectionStats.value.messagesPerSecond = messagesThisSecond
      messagesThisSecond = 0

      // 检查心跳超时
      if (isHeartbeatTimeout.value) {
        connectionStats.value.isConnected = false
      }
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
   * @param connected 是否已连接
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
    // 雷达数据状态
    radarData,
    redRobots,
    blueRobots,
    gameStage,
    remainingTime,
    lastRadarUpdate,

    // 检测数据状态
    currentDetections,
    detectionHistory,
    currentFrameId,
    inferenceTime,
    lastDetectionUpdate,

    // 通信状态
    connectionStats,
    messageHistory,

    // 命令队列
    pendingCommands,
    sentCommands,

    // 计算属性
    gameStageName,
    isGameRunning,
    redRobotList,
    blueRobotList,
    allRobots,
    aliveRedCount,
    aliveBlueCount,
    redTotalHp,
    blueTotalHp,
    detectionCount,
    redDetectionCount,
    blueDetectionCount,
    isDataStale,
    isHeartbeatTimeout,

    // 动作方法
    handleMessage,
    updateRobotStatus,
    updateDetections,
    updateRadarData,
    handleHeartbeat,
    sendCommand,
    markCommandSent,
    generateHeartbeat,
    getRobot,
    getRobotDisplayName,
    clearDetections,
    clearAll,
    startMpsCounter,
    stopMpsCounter,
    setConnectionStatus
  }
})

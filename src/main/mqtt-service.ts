import { ipcMain, BrowserWindow } from 'electron'
import mqtt, { MqttClient, IClientOptions } from 'mqtt'
import * as protobuf from 'protobufjs'
import * as path from 'path'
import * as fs from 'fs'
import { app } from 'electron'
import * as net from 'net'
import { parseIncomingMessage, type ParsedMqttMessage } from './mqtt-protocol'
// eslint-disable-next-line @typescript-eslint/no-require-imports
const Aedes = require('aedes')

let mqttClient: MqttClient | null = null
let mainWindow: BrowserWindow | null = null
let protoRoot: protobuf.Root | null = null

// 本地 Broker 相关
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let aedesBroker: any = null
let brokerServer: net.Server | null = null
let localBrokerPort: number = 1883
type BrokerStatus = 'stopped' | 'starting' | 'running' | 'error'
let brokerStatus: BrokerStatus = 'stopped'

// MQTT 连接状态
type MqttStatus = 'disconnected' | 'connecting' | 'connected' | 'error'
let connectionStatus: MqttStatus = 'disconnected'

// 消息类型映射 (key: 消息名称, value: protobuf.Type)
const messageTypes: Map<string, protobuf.Type> = new Map()

// 上行消息类型列表 (客户端 -> 服务器, package: rm_client_up)
const CLIENT_UP_MESSAGES = [
  'RemoteControl',
  'MapClickInfoNotify',
  'AssemblyCommand',
  'RobotPerformanceSelectionCommand',
  'HeroDeployModeEventCommand',
  'RuneActivateCommand',
  'DartCommand',
  'GuardCtrlCommand',
  'AirSupportCommand'
] as const

// 下行消息类型列表 (服务器 -> 客户端, package: rm_client_down)
const CLIENT_DOWN_MESSAGES = [
  'GameStatus',
  'GlobalUnitStatus',
  'GlobalLogisticsStatus',
  'GlobalSpecialMechanism',
  'Event',
  'RobotInjuryStat',
  'RobotRespawnStatus',
  'RobotStaticStatus',
  'RobotDynamicStatus',
  'RobotModuleStatus',
  'RobotPosition',
  'Buff',
  'PenaltyInfo',
  'RobotPathPlanInfo',
  'RaderInfoToClient',
  'CustomByteBlock',
  'TechCoreMotionStateSync',
  'RobotPerformanceSelectionSync',
  'DeployModeStatusSync',
  'RuneStatusSync',
  'SentinelStatusSync',
  'DartSelectTargetStatusSync',
  'GuardCtrlResult',
  'AirSupportStatusSync'
] as const

/**
 * 获取 proto 文件路径
 */
function getProtoPath(): string {
  // 开发环境
  const devPath = path.join(__dirname, 'proto', 'messages.proto')
  if (fs.existsSync(devPath)) {
    return devPath
  }

  // 打包后环境
  const prodPath = path.join(app.getAppPath(), 'out', 'main', 'proto', 'messages.proto')
  if (fs.existsSync(prodPath)) {
    return prodPath
  }

  // 备用路径
  const altPath = path.join(process.resourcesPath, 'proto', 'messages.proto')
  if (fs.existsSync(altPath)) {
    return altPath
  }

  throw new Error('无法找到 proto 文件')
}

/**
 * 加载 Protobuf 定义
 */
async function loadProtoDefinitions(): Promise<void> {
  if (protoRoot) return

  try {
    const protoPath = getProtoPath()
    console.log('[MQTT] 加载 Proto 文件:', protoPath)

    protoRoot = await protobuf.load(protoPath)

    // 加载上行消息类型
    for (const typeName of CLIENT_UP_MESSAGES) {
      try {
        const type = protoRoot.lookupType(typeName)
        messageTypes.set(typeName, type)
        console.log(`[MQTT] 已加载上行消息: ${typeName}`)
      } catch {
        console.warn(`[MQTT] 未找到上行消息类型: ${typeName}`)
      }
    }

    // 加载下行消息类型
    for (const typeName of CLIENT_DOWN_MESSAGES) {
      try {
        const type = protoRoot.lookupType(typeName)
        messageTypes.set(typeName, type)
        console.log(`[MQTT] 已加载下行消息: ${typeName}`)
      } catch {
        console.warn(`[MQTT] 未找到下行消息类型: ${typeName}`)
      }
    }

    console.log(`[MQTT] Proto 定义加载完成，共 ${messageTypes.size} 个消息类型`)
  } catch (error) {
    console.error('[MQTT] 加载 Proto 定义失败:', error)
    throw error
  }
}

/**
 * 将 camelCase 转换为 snake_case
 */
function camelToSnake(str: string): string {
  return str.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)
}

/**
 * 递归将对象的 camelCase 键转换为 snake_case
 */
function convertKeysToSnakeCase(obj: unknown): unknown {
  if (obj === null || obj === undefined) {
    return obj
  }

  if (Array.isArray(obj)) {
    return obj.map((item) => convertKeysToSnakeCase(item))
  }

  if (typeof obj === 'object') {
    const result: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
      const snakeKey = camelToSnake(key)
      result[snakeKey] = convertKeysToSnakeCase(value)
    }
    return result
  }

  return obj
}

/**
 * 编码 Protobuf 消息
 */
function encodeMessage(typeName: string, data: object): Uint8Array {
  const type = messageTypes.get(typeName)
  if (!type) {
    throw new Error(`未知的消息类型: ${typeName}`)
  }

  // 将 camelCase 字段名转换为 proto 文件中定义的 snake_case
  const snakeCaseData = convertKeysToSnakeCase(data) as object

  const errMsg = type.verify(snakeCaseData)
  if (errMsg) {
    throw new Error(`消息验证失败: ${errMsg}`)
  }

  const message = type.create(snakeCaseData)
  return type.encode(message).finish()
}

/**
 * 解码 Protobuf 消息
 */
function decodeMessage(typeName: string, buffer: Uint8Array): object {
  const type = messageTypes.get(typeName)
  if (!type) {
    throw new Error(`未知的消息类型: ${typeName}`)
  }

  const message = type.decode(buffer)
  return type.toObject(message, {
    longs: Number,
    enums: String,
    bytes: String
  })
}

/**
 * 通知渲染器状态更新
 */
function notifyStatusUpdate(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return

  mainWindow.webContents.send('mqtt-status', {
    status: connectionStatus,
    connected: connectionStatus === 'connected'
  })
}

/**
 * 初始化 MQTT IPC
 */
export function initMqttService(window: BrowserWindow): void {
  mainWindow = window
  console.log('[MQTT] 初始化 IPC')

  // 连接 MQTT
  ipcMain.handle(
    'mqtt-connect',
    async (
      _event,
      config: {
        brokerUrl: string
        clientId?: string
        username?: string
        password?: string
        topics?: string[]
      }
    ) => {
      return connectMqtt(config)
    }
  )

  // 断开连接
  ipcMain.handle('mqtt-disconnect', async () => {
    disconnectMqtt()
    return { success: true }
  })

  // 发布消息
  ipcMain.handle(
    'mqtt-publish',
    async (
      _event,
      data: {
        topic: string
        messageType: string
        payload: object
        qos?: 0 | 1 | 2
        retain?: boolean
      }
    ) => {
      return publishMessage(data)
    }
  )

  // 发布原始消息（不使用 Protobuf）
  ipcMain.handle(
    'mqtt-publish-raw',
    async (
      _event,
      data: {
        topic: string
        message: string | Buffer
        qos?: 0 | 1 | 2
        retain?: boolean
      }
    ) => {
      return publishRawMessage(data)
    }
  )

  // 订阅主题
  ipcMain.handle('mqtt-subscribe', async (_event, topics: string | string[]) => {
    return subscribeTopic(topics)
  })

  // 取消订阅
  ipcMain.handle('mqtt-unsubscribe', async (_event, topics: string | string[]) => {
    return unsubscribeTopic(topics)
  })

  // 获取连接状态
  ipcMain.handle('mqtt-get-status', () => {
    return {
      status: connectionStatus,
      connected: connectionStatus === 'connected'
    }
  })

  // 启动本地 Broker
  ipcMain.handle('mqtt-start-local-broker', async (_event, port: number) => {
    return startLocalBroker(port)
  })

  // 停止本地 Broker
  ipcMain.handle('mqtt-stop-local-broker', async () => {
    return stopLocalBroker()
  })

  // 获取本地 Broker 状态
  ipcMain.handle('mqtt-get-local-broker-status', () => {
    return getLocalBrokerStatus()
  })
}

/**
 * 连接 MQTT Broker
 */
async function connectMqtt(config: {
  brokerUrl: string
  clientId?: string
  username?: string
  password?: string
  topics?: string[]
}): Promise<{ success: boolean; error?: string }> {
  // 确保 Proto 定义已加载
  try {
    await loadProtoDefinitions()
  } catch {
    return { success: false, error: '加载 Proto 定义失败' }
  }

  // 断开现有连接
  if (mqttClient) {
    disconnectMqtt()
  }

  return new Promise((resolve) => {
    try {
      connectionStatus = 'connecting'
      notifyStatusUpdate()

      const options: IClientOptions = {
        clientId: config.clientId || `sharkclient_${Date.now()}`,
        clean: true,
        connectTimeout: 10000,
        keepalive: 60,
        reconnectPeriod: 5000
      }

      if (config.username) {
        options.username = config.username
        options.password = config.password
      }

      console.log('[MQTT] 连接到:', config.brokerUrl)
      mqttClient = mqtt.connect(config.brokerUrl, options)

      mqttClient.on('connect', () => {
        console.log('[MQTT] 连接成功')
        connectionStatus = 'connected'
        notifyStatusUpdate()

        // 自动订阅指定主题
        if (config.topics && config.topics.length > 0) {
          subscribeTopic(config.topics)
        }

        resolve({ success: true })
      })

      mqttClient.on('error', (error) => {
        console.error('[MQTT] 连接错误:', error.message)
        connectionStatus = 'error'
        notifyStatusUpdate()
        resolve({ success: false, error: error.message })
      })

      mqttClient.on('close', () => {
        console.log('[MQTT] 连接关闭')
        connectionStatus = 'disconnected'
        notifyStatusUpdate()
      })

      mqttClient.on('reconnect', () => {
        console.log('[MQTT] 正在重连...')
        connectionStatus = 'connecting'
        notifyStatusUpdate()
      })

      mqttClient.on('message', (topic, message) => {
        handleIncomingMessage(topic, message)
      })
    } catch (error) {
      connectionStatus = 'error'
      notifyStatusUpdate()
      resolve({
        success: false,
        error: error instanceof Error ? error.message : String(error)
      })
    }
  })
}

/**
 * 断开 MQTT 连接
 */
function disconnectMqtt(): void {
  if (mqttClient) {
    mqttClient.end(true)
    mqttClient = null
  }
  connectionStatus = 'disconnected'
  notifyStatusUpdate()
  console.log('[MQTT] 已断开连接')
}

/**
 * 发布 Protobuf 消息
 */
function publishMessage(data: {
  topic: string
  messageType: string
  payload: object
  qos?: 0 | 1 | 2
  retain?: boolean
}): { success: boolean; error?: string } {
  if (!mqttClient || connectionStatus !== 'connected') {
    return { success: false, error: 'MQTT 未连接' }
  }

  try {
    const encoded = encodeMessage(data.messageType, data.payload)

    mqttClient.publish(data.topic, Buffer.from(encoded), {
      qos: data.qos || 0,
      retain: data.retain || false
    })

    console.log(`[MQTT] 发布消息到 ${data.topic}, 类型: ${data.messageType}`)
    return { success: true }
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error)
    console.error('[MQTT] 发布失败:', errorMsg)
    return { success: false, error: errorMsg }
  }
}

/**
 * 发布原始消息
 */
function publishRawMessage(data: {
  topic: string
  message: string | Buffer
  qos?: 0 | 1 | 2
  retain?: boolean
}): { success: boolean; error?: string } {
  if (!mqttClient || connectionStatus !== 'connected') {
    return { success: false, error: 'MQTT 未连接' }
  }

  try {
    mqttClient.publish(data.topic, data.message, {
      qos: data.qos || 0,
      retain: data.retain || false
    })

    console.log(`[MQTT] 发布原始消息到 ${data.topic}`)
    return { success: true }
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error)
    console.error('[MQTT] 发布失败:', errorMsg)
    return { success: false, error: errorMsg }
  }
}

/**
 * 订阅主题
 */
function subscribeTopic(topics: string | string[]): { success: boolean; error?: string } {
  if (!mqttClient || connectionStatus !== 'connected') {
    return { success: false, error: 'MQTT 未连接' }
  }

  try {
    mqttClient.subscribe(topics, { qos: 1 }, (error) => {
      if (error) {
        console.error('[MQTT] 订阅失败:', error.message)
      } else {
        console.log('[MQTT] 已订阅:', topics)
      }
    })
    return { success: true }
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error)
    return { success: false, error: errorMsg }
  }
}

/**
 * 取消订阅
 */
function unsubscribeTopic(topics: string | string[]): { success: boolean; error?: string } {
  if (!mqttClient) {
    return { success: false, error: 'MQTT 未连接' }
  }

  try {
    mqttClient.unsubscribe(topics)
    console.log('[MQTT] 已取消订阅:', topics)
    return { success: true }
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error)
    return { success: false, error: errorMsg }
  }
}

/**
 * Protobuf 解码器包装函数
 */
function protobufDecoder(typeName: string, buffer: Uint8Array): object | null {
  try {
    return decodeMessage(typeName, buffer)
  } catch (error) {
    console.error(`[protobufDecoder] 解码失败 (${typeName}):`, error)
    return null
  }
}

/**
 * 处理收到的消息
 * 使用 mqtt-protocol 模块进行 Protobuf 解析
 */
function handleIncomingMessage(topic: string, message: Buffer): void {
  if (!mainWindow || mainWindow.isDestroyed()) return

  // 使用协议解析模块进行 Protobuf 解析
  const parsed: ParsedMqttMessage = parseIncomingMessage(topic, message, protobufDecoder)

  // 发送解析后的消息到渲染器
  mainWindow.webContents.send('mqtt-message', {
    topic: parsed.topic,
    messageType: parsed.messageType,
    data: parsed.data,
    raw: parsed.raw,
    timestamp: parsed.timestamp,
    parseSuccess: parsed.parseSuccess
  })

  // 如果解析成功，额外发送特定类型的事件 (便于渲染器分别处理)
  if (parsed.parseSuccess && parsed.data) {
    // 根据消息类型发送对应的 IPC 事件
    const eventMap: Record<string, string> = {
      game_status: 'mqtt-game-status',
      global_unit_status: 'mqtt-global-unit',
      global_logistics_status: 'mqtt-global-logistics',
      global_special_mechanism: 'mqtt-global-mechanism',
      event: 'mqtt-event',
      robot_injury_stat: 'mqtt-robot-injury',
      robot_respawn_status: 'mqtt-robot-respawn',
      robot_static_status: 'mqtt-robot-static',
      robot_dynamic_status: 'mqtt-robot-dynamic',
      robot_module_status: 'mqtt-robot-module',
      robot_position: 'mqtt-robot-position',
      buff: 'mqtt-buff',
      penalty_info: 'mqtt-penalty',
      robot_path_plan_info: 'mqtt-path-plan',
      rader_info_to_client: 'mqtt-radar',
      custom_byte_block: 'mqtt-custom-data',
      tech_core_motion_state_sync: 'mqtt-tech-core',
      robot_performance_selection_sync: 'mqtt-performance-sync',
      deploy_mode_status_sync: 'mqtt-deploy-sync',
      rune_status_sync: 'mqtt-rune-sync',
      sentinel_status_sync: 'mqtt-sentinel-sync',
      dart_select_target_status_sync: 'mqtt-dart-sync',
      guard_ctrl_result: 'mqtt-guard-result',
      air_support_status_sync: 'mqtt-air-support-sync'
    }

    const eventName = eventMap[parsed.messageType]
    if (eventName) {
      mainWindow.webContents.send(eventName, parsed.data)
    }
  }
}

/**
 * 启动本地 MQTT Broker
 */
function startLocalBroker(
  port: number = 1883
): Promise<{ success: boolean; port?: number; error?: string }> {
  return new Promise((resolve) => {
    if (brokerServer) {
      resolve({ success: true, port: localBrokerPort })
      return
    }

    try {
      brokerStatus = 'starting'
      notifyBrokerStatusUpdate()

      localBrokerPort = port
      aedesBroker = new Aedes()

      brokerServer = net.createServer(aedesBroker.handle)

      // 监听客户端连接
      aedesBroker.on('client', (client: { id: string }) => {
        console.log('[Local Broker] 客户端连接:', client.id)
      })

      // 监听客户端断开
      aedesBroker.on('clientDisconnect', (client: { id: string }) => {
        console.log('[Local Broker] 客户端断开:', client.id)
      })

      // 监听发布消息
      aedesBroker.on('publish', (packet: { topic: string }, client: { id: string } | null) => {
        if (client) {
          console.log('[Local Broker] 消息发布:', packet.topic, 'from', client.id)
        }
      })

      brokerServer.listen(port, () => {
        console.log('[Local Broker] 启动成功，端口:', port)
        brokerStatus = 'running'
        notifyBrokerStatusUpdate()
        resolve({ success: true, port })
      })

      brokerServer.on('error', (err: NodeJS.ErrnoException) => {
        console.error('[Local Broker] 启动失败:', err.message)
        brokerStatus = 'error'
        notifyBrokerStatusUpdate()

        if (err.code === 'EADDRINUSE') {
          resolve({ success: false, error: `端口 ${port} 已被占用` })
        } else {
          resolve({ success: false, error: err.message })
        }
      })
    } catch (error) {
      brokerStatus = 'error'
      notifyBrokerStatusUpdate()
      resolve({ success: false, error: String(error) })
    }
  })
}

/**
 * 停止本地 MQTT Broker
 */
function stopLocalBroker(): Promise<{ success: boolean }> {
  return new Promise((resolve) => {
    if (!brokerServer) {
      brokerStatus = 'stopped'
      notifyBrokerStatusUpdate()
      resolve({ success: true })
      return
    }

    try {
      // 先关闭 aedes
      if (aedesBroker) {
        aedesBroker.close(() => {
          console.log('[Local Broker] Aedes 已关闭')
        })
        aedesBroker = null
      }

      // 关闭服务器
      brokerServer.close(() => {
        console.log('[Local Broker] 服务器已停止')
        brokerServer = null
        brokerStatus = 'stopped'
        notifyBrokerStatusUpdate()
        resolve({ success: true })
      })
    } catch (error) {
      console.error('[Local Broker] 停止失败:', error)
      brokerServer = null
      aedesBroker = null
      brokerStatus = 'stopped'
      notifyBrokerStatusUpdate()
      resolve({ success: true })
    }
  })
}

/**
 * 获取本地 Broker 状态
 */
function getLocalBrokerStatus(): { status: BrokerStatus; port: number } {
  return {
    status: brokerStatus,
    port: localBrokerPort
  }
}

/**
 * 通知渲染器 Broker 状态更新
 */
function notifyBrokerStatusUpdate(): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('mqtt-broker-status', {
      status: brokerStatus,
      port: localBrokerPort
    })
  }
}

/**
 * 清理资源
 */
export async function cleanupMqttService(): Promise<void> {
  disconnectMqtt()
  await stopLocalBroker()
  mainWindow = null
}

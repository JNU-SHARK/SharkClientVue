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
    bytes: Array // 保持为数组格式，便于后续处理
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

  // 调试：打印原始消息信息
  if (topic.toLowerCase().includes('custom')) {
    console.log(
      `[MQTT 原始] topic=${topic}, buffer长度=${message.length}, 前20字节=`,
      Array.from(message.slice(0, 20))
    )
  }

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

/**
 * 解析自定义数据块
 * @param protoPath proto文件路径
 * @param buffer 数据buffer
 */
export async function parseCustomData(protoPath: string, buffer: Uint8Array): Promise<unknown> {
  try {
    // 从 proto 路径推导 xml 配置路径
    const xmlPath = protoPath.replace(/\.proto$/, '.xml')

    // 解析绝对路径
    let absoluteXmlPath = xmlPath
    if (!path.isAbsolute(xmlPath)) {
      absoluteXmlPath = path.join(app.getAppPath(), xmlPath)
      if (!fs.existsSync(absoluteXmlPath)) {
        absoluteXmlPath = path.join(process.resourcesPath, xmlPath)
      }
    }

    console.log(`[CustomData] 开始解析, XML配置: ${absoluteXmlPath}, 数据长度: ${buffer.length}`)
    console.log(`[CustomData] 原始数据前20字节:`, Array.from(buffer.slice(0, 20)))

    if (!fs.existsSync(absoluteXmlPath)) {
      console.error(`[CustomData] XML 配置文件不存在: ${absoluteXmlPath}`)
      return null
    }

    // 读取并解析 XML 配置
    const xmlContent = fs.readFileSync(absoluteXmlPath, 'utf-8')
    const config = parseXmlConfigV2(xmlContent)

    if (!config) {
      console.error('[CustomData] XML 配置解析失败')
      return null
    }

    console.log(`[CustomData] 配置加载成功: ${config.name}`)

    // 根据模式解析二进制数据
    const result = parseByConfigV2(buffer, config)

    console.log(`[CustomData] 解析完成:`, result)
    return result
  } catch (error) {
    console.error('[CustomData] 解析自定义数据失败:', error)
    return null
  }
}

// ==================== 新版 XML 配置结构 ====================

interface LayoutField {
  name: string
  type: string
  offset: number
  size: number
  desc?: string
}

interface ImageBlockStructure {
  name: string
  offset: number
  size: number
  fields: LayoutField[]
}

interface ModeConfig {
  modeValue: number
  usedBytes: number
  fields: LayoutField[]
  companionFields: LayoutField[]
  imageBlock?: ImageBlockStructure
  paddingOffset: number
  paddingSize: number
}

interface CustomDataConfigV2 {
  name: string
  description: string
  frameSize: number
  pureDataMode?: ModeConfig
  imageDataMode?: ModeConfig
}

/**
 * 解析新版 XML 配置文件 (支持双模式)
 */
function parseXmlConfigV2(xmlContent: string): CustomDataConfigV2 | null {
  try {
    // 辅助函数
    const getTagValue = (content: string, tag: string): string => {
      const match = content.match(new RegExp(`<${tag}[^>]*>([^<]*)</${tag}>`))
      return match ? match[1].trim() : ''
    }

    const parseHexOrInt = (value: string): number => {
      if (value.startsWith('0x') || value.startsWith('0X')) {
        return parseInt(value, 16)
      }
      return parseInt(value) || 0
    }

    const getAttr = (tag: string, attr: string, content: string): string => {
      const tagMatch = content.match(new RegExp(`<${tag}[^>]*${attr}="([^"]*)"[^>]*>`))
      return tagMatch ? tagMatch[1] : ''
    }

    // 解析基本信息
    const name = getTagValue(xmlContent, 'Name')
    const description = getTagValue(xmlContent, 'Description')
    const frameSize = parseInt(getTagValue(xmlContent, 'FrameSize')) || 150

    // 解析 PureDataMode
    let pureDataMode: ModeConfig | undefined
    const pureMatch = xmlContent.match(/<PureDataMode>([\s\S]*?)<\/PureDataMode>/)
    if (pureMatch) {
      pureDataMode = parseModeConfig(pureMatch[1], getTagValue, parseHexOrInt, getAttr)
    }

    // 解析 ImageDataMode
    let imageDataMode: ModeConfig | undefined
    const imageMatch = xmlContent.match(/<ImageDataMode>([\s\S]*?)<\/ImageDataMode>/)
    if (imageMatch) {
      imageDataMode = parseModeConfig(imageMatch[1], getTagValue, parseHexOrInt, getAttr)
    }

    return { name, description, frameSize, pureDataMode, imageDataMode }
  } catch (error) {
    console.error('[CustomData] XML V2 解析错误:', error)
    return null
  }
}

/**
 * 解析单个模式配置
 */
function parseModeConfig(
  modeContent: string,
  getTagValue: (c: string, t: string) => string,
  parseHexOrInt: (v: string) => number,
  _getAttr: (tag: string, attr: string, content: string) => string
): ModeConfig {
  const modeValue = parseHexOrInt(getTagValue(modeContent, 'ModeValue'))
  const usedBytes = parseInt(getTagValue(modeContent, 'UsedBytes')) || 0

  // 解析 Layout 中的 Field
  const fields: LayoutField[] = []
  const fieldRegex = /<Field\s+index="(\d+)"\s+offset="([^"]+)">([\s\S]*?)<\/Field>/g
  let fieldMatch
  while ((fieldMatch = fieldRegex.exec(modeContent)) !== null) {
    const offset = parseHexOrInt(fieldMatch[2])
    const fieldContent = fieldMatch[3]
    fields.push({
      name: getTagValue(fieldContent, 'Name'),
      type: getTagValue(fieldContent, 'Type'),
      offset,
      size: parseInt(getTagValue(fieldContent, 'Size')) || 0
    })
  }

  // 解析 CompanionField
  const companionFields: LayoutField[] = []
  const companionRegex =
    /<CompanionField\s+index="(\d+)"\s+offset="([^"]+)">([\s\S]*?)<\/CompanionField>/g
  let companionMatch
  while ((companionMatch = companionRegex.exec(modeContent)) !== null) {
    const offset = parseHexOrInt(companionMatch[2])
    const fieldContent = companionMatch[3]
    companionFields.push({
      name: getTagValue(fieldContent, 'Name'),
      type: getTagValue(fieldContent, 'Type'),
      offset,
      size: parseInt(getTagValue(fieldContent, 'Size')) || 0
    })
  }

  // 解析 ImageBlock
  let imageBlock: ImageBlockStructure | undefined
  const imageBlockMatch = modeContent.match(
    /<ImageBlock\s+offset="([^"]+)"\s+size="(\d+)">([\s\S]*?)<\/ImageBlock>/
  )
  if (imageBlockMatch) {
    const ibOffset = parseHexOrInt(imageBlockMatch[1])
    const ibSize = parseInt(imageBlockMatch[2])
    const ibContent = imageBlockMatch[3]
    const ibName = getTagValue(ibContent, 'Name')

    // 解析 ImageBlock 内部字段
    const ibFields: LayoutField[] = []
    const ibFieldRegex =
      /<Field\s+name="([^"]+)"\s+offset="([^"]+)"\s+type="([^"]+)"\s+size="(\d+)"[^>]*>/g
    let ibFieldMatch
    while ((ibFieldMatch = ibFieldRegex.exec(ibContent)) !== null) {
      ibFields.push({
        name: ibFieldMatch[1],
        type: ibFieldMatch[3],
        offset: parseHexOrInt(ibFieldMatch[2]),
        size: parseInt(ibFieldMatch[4])
      })
    }

    imageBlock = { name: ibName, offset: ibOffset, size: ibSize, fields: ibFields }
  }

  // 解析 Padding
  const paddingMatch = modeContent.match(/<Padding\s+offset="([^"]+)"\s+size="(\d+)"/)
  const paddingOffset = paddingMatch ? parseHexOrInt(paddingMatch[1]) : 0
  const paddingSize = paddingMatch ? parseInt(paddingMatch[2]) : 0

  return { modeValue, usedBytes, fields, companionFields, imageBlock, paddingOffset, paddingSize }
}

/**
 * 根据新版配置解析二进制数据
 */
function parseByConfigV2(buffer: Uint8Array, config: CustomDataConfigV2): Record<string, unknown> {
  const dataView = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength)
  const result: Record<string, unknown> = {}

  // 读取 mode 字节 (offset 0)
  const mode = buffer[0]
  result['mode'] = mode
  result['modeName'] = mode === 0x00 ? 'PureData' : mode === 0x01 ? 'ImageData' : 'Unknown'

  // 根据模式选择配置
  let modeConfig: ModeConfig | undefined
  if (mode === 0x00 && config.pureDataMode) {
    modeConfig = config.pureDataMode
    console.log('[CustomData] 使用纯数据模式解析')
  } else if (mode === 0x01 && config.imageDataMode) {
    modeConfig = config.imageDataMode
    console.log('[CustomData] 使用图片数据模式解析')
  } else {
    console.warn(`[CustomData] 未知模式: 0x${mode.toString(16)}, 尝试自动检测`)
    // 默认尝试图片模式
    modeConfig = config.imageDataMode || config.pureDataMode
  }

  if (!modeConfig) {
    console.error('[CustomData] 无有效的模式配置')
    return result
  }

  // 解析普通字段
  for (const field of modeConfig.fields) {
    result[field.name] = readPrimitiveAtOffset(dataView, field.offset, field.type)
  }

  // 解析伴随字段
  for (const field of modeConfig.companionFields) {
    result[field.name] = readPrimitiveAtOffset(dataView, field.offset, field.type)
  }

  // 解析 ImageBlock
  if (modeConfig.imageBlock) {
    const ib = modeConfig.imageBlock
    const imageBlockResult: Record<string, unknown> = {}

    for (const field of ib.fields) {
      const absoluteOffset = ib.offset + field.offset
      if (field.type.includes('[')) {
        // 数组类型 (如 uint8_t[120])
        const arrayMatch = field.type.match(/(\w+)\[(\d+)\]/)
        if (arrayMatch) {
          const arraySize = parseInt(arrayMatch[2])
          imageBlockResult[field.name] = Array.from(
            buffer.slice(absoluteOffset, absoluteOffset + arraySize)
          )
        }
      } else {
        imageBlockResult[field.name] = readPrimitiveAtOffset(dataView, absoluteOffset, field.type)
      }
    }

    result[ib.name] = imageBlockResult
  }

  return result
}

/**
 * 在指定偏移读取基本类型
 */
function readPrimitiveAtOffset(dataView: DataView, offset: number, type: string): unknown {
  try {
    switch (type) {
      case 'int8_t':
        return dataView.getInt8(offset)
      case 'uint8_t':
        return dataView.getUint8(offset)
      case 'int16_t':
        return dataView.getInt16(offset, true)
      case 'uint16_t':
        return dataView.getUint16(offset, true)
      case 'int32_t':
        return dataView.getInt32(offset, true)
      case 'uint32_t':
        return dataView.getUint32(offset, true)
      case 'int64_t':
        return dataView.getBigInt64(offset, true)
      case 'uint64_t':
        return dataView.getBigUint64(offset, true)
      case 'float':
        return dataView.getFloat32(offset, true)
      case 'double':
        return dataView.getFloat64(offset, true)
      case 'bool':
        return dataView.getUint8(offset) !== 0
      default:
        console.warn(`[CustomData] 未知类型: ${type}`)
        return 0
    }
  } catch (e) {
    console.error(`[CustomData] 读取失败 offset=${offset}, type=${type}:`, e)
    return 0
  }
}

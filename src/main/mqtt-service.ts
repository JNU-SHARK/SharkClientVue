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

// 消息类型映射
const messageTypes: Map<string, protobuf.Type> = new Map()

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

    // 缓存消息类型
    const types = [
      'RobotStatus',
      'Detection',
      'DetectionList',
      'RadarData',
      'ControlCommand',
      'Heartbeat',
      'MessageWrapper'
    ]

    for (const typeName of types) {
      const type = protoRoot.lookupType(`sharkclient.${typeName}`)
      messageTypes.set(typeName, type)
    }

    console.log('[MQTT] Proto 定义加载完成')
  } catch (error) {
    console.error('[MQTT] 加载 Proto 定义失败:', error)
    throw error
  }
}

/**
 * 编码 Protobuf 消息
 */
function encodeMessage(typeName: string, data: object): Uint8Array {
  const type = messageTypes.get(typeName)
  if (!type) {
    throw new Error(`未知的消息类型: ${typeName}`)
  }

  const errMsg = type.verify(data)
  if (errMsg) {
    throw new Error(`消息验证失败: ${errMsg}`)
  }

  const message = type.create(data)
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
  } catch {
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
    switch (parsed.messageType) {
      case 'game_status':
        mainWindow.webContents.send('mqtt-game-status', parsed.data)
        break
      case 'robot_dynamic_status':
        mainWindow.webContents.send('mqtt-robot-dynamic', parsed.data)
        break
      case 'robot_static_status':
        mainWindow.webContents.send('mqtt-robot-static', parsed.data)
        break
      case 'robot_position':
        mainWindow.webContents.send('mqtt-robot-position', parsed.data)
        break
      case 'global_unit_status':
        mainWindow.webContents.send('mqtt-global-unit', parsed.data)
        break
      case 'event':
        mainWindow.webContents.send('mqtt-event', parsed.data)
        break
      case 'buff':
        mainWindow.webContents.send('mqtt-buff', parsed.data)
        break
      // 可以根据需要添加更多类型
      default:
        // 其他消息类型通过通用事件发送
        break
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

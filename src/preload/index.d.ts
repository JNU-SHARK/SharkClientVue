import { ElectronAPI } from '@electron-toolkit/preload'

export interface RobotTelemetry {
  battery: number
  x: number
  y: number
  heading: number
  timestamp: number
}

// --- 机器人配置类型 (简化版 - 只用于自定义数据协议路径) ---
export interface RobotTypeConfig {
  customDataProto?: string
}

export interface RobotMapping {
  type: string
  team: string
  number: number
  id: number // 唯一ID，由用户预先与服务器协商确定
}

export interface RobotConfigFile {
  robotTypes: Record<string, RobotTypeConfig>
  robotMappings: Record<string, RobotMapping>
}

export interface RobotConfigResult {
  type: string
  team: string
  number: number
  id: number // 唯一ID
  typeConfig: RobotTypeConfig
}
// --- 结束 ---

// --- UDP 图传编码类型 ---
export type UdpCodecType = 'mjpeg' | 'h264' | 'h265' | 'auto'

export interface UdpFrameInfo {
  type: 'jpeg' | 'h264' | 'h265' | 'unknown'
  isKeyframe: boolean
  nalType?: number
  timestamp: number
}

export interface UdpFrameData {
  data: ArrayBuffer
  info: UdpFrameInfo
}
// --- 结束 ---

export interface RobotAPI {
  selectDirectory: () => Promise<string>
  selectFile: () => Promise<string>
  startPythonServer: (pythonProjectPath: string) => Promise<{ success: boolean }>
  onPythonServerStatus: (callback: (status: string) => void) => () => void
  getPythonProjectPath: () => Promise<string | undefined>
  sendRobotCommand: (cmd: string, payload?: unknown) => void
  invokeRobot: (method: string, ...args: unknown[]) => Promise<unknown>
  onTelemetry: (callback: (data: RobotTelemetry) => void) => () => void

  // --- 新增: 边界框数据持久化 API ---
  getBoundaryCorners: () => Promise<{ x: number; y: number }[] | undefined>
  setBoundaryCorners: (corners: { x: number; y: number }[]) => void
  // --- 结束 ---

  // --- 新增: 通用设置 API ---
  getSetting: (key: string) => Promise<unknown>
  saveSetting: (key: string, value: unknown) => Promise<boolean>
  // --- 结束 ---

  // --- 新增: 获取3D模型文件路径 ---
  getModelPath: (relativePath: string) => Promise<string | null>
  readModelFile: (relativePath: string) => Promise<ArrayBuffer | null>
  // --- 结束 ---

  // --- 新增: 预加载的3D模型 API ---
  getPreloadedModel: () => Promise<{
    gltfData: ArrayBuffer | null
    binData: ArrayBuffer | null
  } | null>
  isModelPreloaded: () => Promise<boolean>
  // --- 结束 ---

  // --- 准星配置持久化 API ---
  getCrosshairPresets: () => Promise<Array<{ name: string; config: Record<string, unknown> }>>
  saveCrosshairPreset: (preset: { name: string; config: Record<string, unknown> }) => void
  deleteCrosshairPreset: (presetName: string) => void

  // --- 自定义数据块配置 API ---
  getCustomDataBlocks: () => Promise<unknown[]>
  saveCustomDataBlocks: (blocks: unknown[]) => Promise<{ success: boolean }>
  syncSendDataProto: (
    blocks: unknown[]
  ) => Promise<{ success: boolean; path?: string; error?: string }>
  parseCustomData: (protoPath: string, buffer: Uint8Array) => Promise<any>
  // --- 结束 ---

  getAppInfo: () => Promise<{ name: string; version: string }>
  getRobotTypes: () => Promise<string[]>

  // --- 新增: 机器人配置 API ---
  getRobotConfig: () => Promise<RobotConfigFile | null>
  getRobotConfigByName: (robotName: string) => Promise<RobotConfigResult | null>
  // --- 结束 ---

  // --- 新增: 读取 YAML 配置文件 ---
  readYamlConfig: (filename: string) => Promise<unknown>
  // --- 结束 ---

  // --- HUD 模板管理 API ---
  hud: {
    getTemplates: () => Promise<Array<{ filename: string; content: string }>>
    saveTemplate: (
      filename: string,
      content: string
    ) => Promise<{ success: boolean; error?: string }>
    updateTemplateTitle: (
      id: string,
      newTitle: string
    ) => Promise<{ success: boolean; error?: string }>
    deleteTemplate: (id: string) => Promise<{ success: boolean; error?: string }>
    onTemplateChanged: (
      callback: (data: { eventType: string; filename: string }) => void
    ) => () => void
  }
  // --- 结束 ---

  // --- Dashboard 界面配置管理 API ---
  dashboardConfig: {
    list: () => Promise<{
      success: boolean
      configs: Array<{ filename: string; name: string; modifiedAt: string }>
      error?: string
    }>
    load: (filename: string) => Promise<{
      success: boolean
      content?: string
      error?: string
    }>
    save: (filename: string, content: string) => Promise<{ success: boolean; error?: string }>
    delete: (filename: string) => Promise<{ success: boolean; error?: string }>
    checkPanelUsage: (panelId: string) => Promise<{
      success: boolean
      usedBy: Array<{ filename: string; name: string }>
      error?: string
    }>
  }
  // --- 结束 ---

  // --- 固定图形管理 API ---
  graphic: {
    getAllCategories: () => Promise<{
      basic: Array<{ filename: string; content: string }>
      dynamic: Array<{ filename: string; content: string }>
      fix: Array<{ filename: string; content: string }>
    }>
    getList: () => Promise<Array<{ filename: string; content: string }>>
    save: (filename: string, content: string) => Promise<{ success: boolean; error?: string }>
    delete: (filename: string) => Promise<{ success: boolean; error?: string }>
    rename: (oldName: string, newName: string) => Promise<{ success: boolean; error?: string }>
  }
  // --- 结束 ---

  // --- 新增: 地形数据保存 API ---
  saveTerrainData: (data: unknown) => Promise<{ success: boolean; error?: string }>
  loadTerrainData: () => Promise<{
    success: boolean
    data?: {
      data: number[][]
      minX: number
      minZ: number
      stepX: number
      stepZ: number
      density: number
    }
    error?: string
  }>
  // --- 结束 ---

  // --- 地图配置管理 API ---
  mapConfig: {
    list: () => Promise<{
      success: boolean
      configs: Array<{ name: string; filename: string; createdAt?: string }>
      error?: string
    }>
    load: (filename: string) => Promise<{
      success: boolean
      config?: {
        name: string
        boundary: {
          corners: Array<{ x: number; z: number }>
          wallHeight: number
          wallColor: string
          wallOpacity: number
        }
        terrain?: {
          data: number[][]
          minX: number
          minZ: number
          stepX: number
          stepZ: number
          density: number
        } | null
        modelTransform?: {
          positionX: number
          positionY: number
          positionZ: number
          rotationX: number
          rotationY: number
          rotationZ: number
        }
      }
      error?: string
    }>
    save: (data: {
      name: string
      boundary: {
        corners: Array<{ x: number; z: number }>
        wallHeight: number
        wallColor: string
        wallOpacity: number
      }
      terrain?: {
        data: number[][]
        minX: number
        minZ: number
        stepX: number
        stepZ: number
        density: number
      } | null
      modelTransform?: {
        positionX: number
        positionY: number
        positionZ: number
        rotationX: number
        rotationY: number
        rotationZ: number
      }
    }) => Promise<{ success: boolean; filename?: string; error?: string }>
    delete: (filename: string) => Promise<{ success: boolean; error?: string }>
  }
  // --- 结束 ---

  openDevTools: () => Promise<void>
  closeDevTools: () => Promise<void>
  isDevToolsOpened: () => Promise<boolean>
  setF11Shortcut: (enabled: boolean) => void
  logWorkerMessage: (message: string) => void // 新增
  getRandomBytes: (size: number) => Uint8Array // 新增, 用于 WebRTC shim
  readVideoFile: (filePath: string) => Promise<ArrayBuffer> // 新增
  // --- 新增: 比赛状态控制 ---
  setMatchStatus: (status: 'waiting' | 'technical_pause' | 'paused' | 'running') => void
  onMatchStatusChanged: (
    callback: (status: 'waiting' | 'technical_pause' | 'paused' | 'running') => void
  ) => () => void
  minimize: () => void
  maximize: () => void
  close: () => void
  onMaximizedStateChanged: (callback: (isMaximized: boolean) => void) => () => void

  // --- Python 检测服务 API ---
  detection: {
    startServer: () => Promise<{ success: boolean; port: number; message?: string }>
    stopServer: () => Promise<{ success: boolean }>
    getStatus: () => Promise<{ running: boolean; port: number }>
  }
  // --- 结束 ---

  // --- 共享内存/Named Pipe 高性能通信 API ---
  shm: {
    connect: () => Promise<{ success: boolean; message?: string; error?: string }>
    disconnect: () => Promise<{ success: boolean }>
    status: () => Promise<{ connected: boolean }>
    detect: (data: {
      jpegData: Uint8Array
      config?: {
        armorConf?: number
        carConf?: number
        iouThreshold?: number
        maxSize?: number
      }
    }) => Promise<{
      success: boolean
      detections?: Array<{
        bbox: [number, number, number, number]
        class_name: string
        confidence: number
        team?: string
      }>
      image_size?: { width: number; height: number }
      armor_count?: number
      car_count?: number
      total_count?: number
      inference_time?: number
      clientTotalTime?: number
      error?: string
    }>
  }
  // --- 结束 ---

  // --- Pipe 服务器管理 API ---
  pipeServer: {
    start: (pythonProjectPath: string) => Promise<{
      success: boolean
      status: 'stopped' | 'starting' | 'running' | 'error'
    }>
    stop: () => Promise<{ success: boolean }>
    getStatus: () => Promise<{
      running: boolean
      status: 'stopped' | 'starting' | 'running' | 'error'
    }>
    onStatusChanged: (callback: (status: string) => void) => () => void
  }
  // --- 结束 ---

  // --- UDP 图传视频流 API ---
  udpStream: {
    start: (config: {
      host: string
      port: number
      bufferSize: number
      codec: UdpCodecType
    }) => Promise<{
      success: boolean
      error?: string
    }>
    stop: () => Promise<{ success: boolean }>
    getStatus: () => Promise<{
      running: boolean
      host?: string
      port?: number
    }>
    onFrame: (callback: (frameData: UdpFrameData) => void) => () => void
    onError: (callback: (error: string) => void) => () => void
  }
  // --- 结束 ---

  // --- WebRTC 信令服务器 API ---
  startSignalingServer?: () => Promise<{
    success: boolean
    address?: string
    error?: string
  }>
  stopSignalingServer?: () => Promise<{ success: boolean }>

  // --- 车辆物理配置 API ---
  readVehiclePhysicsConfig: (vehicleId: string) => Promise<string>
  listVehiclePhysicsConfigs: () => Promise<Array<{ id: string; name: string }>>
  // --- 结束 ---
  onSignalingStatus?: (
    callback: (data: { status: string; address?: string; clients?: number }) => void
  ) => () => void
  onSignalingOffer?: (
    callback: (data: { clientId: string; offer: RTCSessionDescriptionInit }) => void
  ) => () => void
  sendSignalingAnswer?: (clientId: string, answer: RTCSessionDescriptionInit) => void
  sendSignalingCandidate?: (clientId: string, candidate: RTCIceCandidateInit) => void
  // --- 结束 ---

  // --- MQTT API ---
  mqtt: {
    connect: (config: {
      brokerUrl: string
      clientId?: string
      username?: string
      password?: string
      topics?: string[]
    }) => Promise<{ success: boolean; error?: string }>
    disconnect: () => Promise<{ success: boolean }>
    publish: (data: {
      topic: string
      messageType: string
      payload: object
      qos?: 0 | 1 | 2
      retain?: boolean
    }) => Promise<{ success: boolean; error?: string }>
    publishRaw: (data: {
      topic: string
      message: string
      qos?: 0 | 1 | 2
      retain?: boolean
    }) => Promise<{ success: boolean; error?: string }>
    subscribe: (topics: string | string[]) => Promise<{ success: boolean; error?: string }>
    unsubscribe: (topics: string | string[]) => Promise<{ success: boolean; error?: string }>
    getStatus: () => Promise<{ status: string; connected: boolean }>
    onStatus: (callback: (data: { status: string; connected: boolean }) => void) => () => void
    onMessage: (
      callback: (data: {
        topic: string
        messageType: string
        data: object | string
        raw: string
        timestamp: number
        parseSuccess?: boolean
      }) => void
    ) => () => void
    // 类型化消息监听器
    onRobotStatus: (
      callback: (data: {
        robotId: number
        team: 'red' | 'blue'
        hp: number
        maxHp: number
        x: number
        y: number
        yaw: number
        isAlive: boolean
        timestamp: number
      }) => void
    ) => () => void
    onDetectionList: (
      callback: (data: {
        detections: Array<{
          x1: number
          y1: number
          x2: number
          y2: number
          classId: number
          className: string
          confidence: number
          team: 'red' | 'blue' | 'neutral'
        }>
        frameId: number
        timestamp: number
        inferenceTime: number
      }) => void
    ) => () => void
    onRadarData: (
      callback: (data: {
        robots: Array<{
          robotId: number
          team: 'red' | 'blue'
          hp: number
          maxHp: number
          x: number
          y: number
          yaw: number
          isAlive: boolean
          timestamp: number
        }>
        timestamp: number
        gameStage: number
        remainingTime: number
      }) => void
    ) => () => void
    onHeartbeat: (
      callback: (data: { clientId: string; timestamp: number; version: string }) => void
    ) => () => void
    // 本地 Broker API
    startLocalBroker: (port: number) => Promise<{ success: boolean; port?: number; error?: string }>
    stopLocalBroker: () => Promise<{ success: boolean }>
    getLocalBrokerStatus: () => Promise<{ status: string; port: number }>
    onLocalBrokerStatus: (callback: (data: { status: string; port: number }) => void) => () => void
  }
  // --- 结束 ---
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: RobotAPI
    secureRandom: { getRandomValues: (size: number) => Uint8Array }
    BufferPolyfill?: typeof Buffer
  }
}

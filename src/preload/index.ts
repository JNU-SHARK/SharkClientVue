import { contextBridge, ipcRenderer, IpcRendererEvent } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import { RobotAPI, RobotTelemetry, UdpFrameData } from './index.d'
import * as crypto from 'crypto'

const api: RobotAPI = {
  selectDirectory: () => ipcRenderer.invoke('select-directory'),
  selectFile: () => ipcRenderer.invoke('select-file'),
  startPythonServer: (pythonProjectPath: string) =>
    ipcRenderer.invoke('start-python-server', pythonProjectPath),

  // 监听 Python 服务器状态
  onPythonServerStatus: (callback: (status: string) => void) => {
    const listener = (_event: IpcRendererEvent, status: string): void => callback(status)
    ipcRenderer.on('python-server-status', listener)
    return () => {
      ipcRenderer.removeListener('python-server-status', listener)
    }
  },

  // 获取Python项目路径
  getPythonProjectPath: () => ipcRenderer.invoke('get-python-project-path'),

  sendRobotCommand: (cmd: string, payload?: unknown) => {
    ipcRenderer.send('robot-command', { cmd, payload })
  },
  invokeRobot: (method: string, ...args: unknown[]) => {
    return ipcRenderer.invoke('robot-invoke', method, ...args)
  },
  onTelemetry: (callback: (data: RobotTelemetry) => void) => {
    const listener = (_event: IpcRendererEvent, data: RobotTelemetry): void => callback(data)
    ipcRenderer.on('robot-telemetry', listener)
    // 返回一个清理函数
    return () => {
      ipcRenderer.removeListener('robot-telemetry', listener)
    }
  },

  // --- 新增: 边界框数据持久化 API ---
  getBoundaryCorners: () => ipcRenderer.invoke('get-boundary-corners'),
  setBoundaryCorners: (corners: { x: number; y: number }[]) =>
    ipcRenderer.send('set-boundary-corners', corners),
  // --- 结束 ---

  // --- 新增: 通用设置 API ---
  getSetting: (key: string) => ipcRenderer.invoke('get-setting', key),
  saveSetting: (key: string, value: unknown) => ipcRenderer.invoke('save-setting', key, value),
  // --- 结束 ---

  // --- 新增: 获取3D模型文件路径 ---
  getModelPath: (relativePath: string) => ipcRenderer.invoke('get-model-path', relativePath),
  readModelFile: (relativePath: string) => ipcRenderer.invoke('read-model-file', relativePath),
  // --- 结束 ---

  // --- 新增: 预加载的3D模型 API ---
  getPreloadedModel: () => ipcRenderer.invoke('get-preloaded-model'),
  isModelPreloaded: () => ipcRenderer.invoke('is-model-preloaded'),
  // --- 结束 ---

  // --- 准星配置持久化 API ---
  getCrosshairPresets: () => ipcRenderer.invoke('get-crosshair-presets'),
  saveCrosshairPreset: (preset: { name: string; config: Record<string, unknown> }) =>
    ipcRenderer.send('save-crosshair-preset', preset),
  deleteCrosshairPreset: (presetName: string) =>
    ipcRenderer.send('delete-crosshair-preset', presetName),

  // --- 自定义数据块配置 API ---
  getCustomDataBlocks: () => ipcRenderer.invoke('get-custom-data-blocks'),
  saveCustomDataBlocks: (blocks: unknown[]) =>
    ipcRenderer.invoke('save-custom-data-blocks', blocks),
  syncSendDataProto: (blocks: unknown[]) => ipcRenderer.invoke('sync-send-data-proto', blocks),
  parseCustomData: (protoPath: string, buffer: Uint8Array) =>
    ipcRenderer.invoke('parse-custom-data', protoPath, buffer),
  // --- 结束 ---

  // --- 新增: 获取应用信息的方法 ---
  getAppInfo: () => ipcRenderer.invoke('get-app-info'),

  // --- 新增: 获取机器人列表 ---
  getRobotTypes: () => ipcRenderer.invoke('get-robot-types'),

  // --- 新增: 获取机器人配置 ---
  getRobotConfig: () => ipcRenderer.invoke('get-robot-config'),
  getRobotConfigByName: (robotName: string) =>
    ipcRenderer.invoke('get-robot-config-by-name', robotName),

  // --- 新增: 读取 YAML 配置文件 ---
  readYamlConfig: (filename: string) => ipcRenderer.invoke('read-yaml-config', filename),

  // --- F11 快捷键控制 ---
  setF11Shortcut: (enabled: boolean) => ipcRenderer.send('set-f11-shortcut', enabled),

  // --- DevTools 控制 ---
  openDevTools: () => ipcRenderer.invoke('open-devtools'),
  closeDevTools: () => ipcRenderer.invoke('close-devtools'),
  isDevToolsOpened: () => ipcRenderer.invoke('is-devtools-opened'),

  // --- 新增: 从 Worker 记录消息到主进程 ---
  logWorkerMessage: (message: string) => ipcRenderer.send('log-worker-message', message),

  // --- 新增: 读取本地视频文件 ---
  readVideoFile: (filePath: string) => ipcRenderer.invoke('read-video-file', filePath),

  // --- Python 检测服务 API ---
  detection: {
    startServer: () => ipcRenderer.invoke('detection:start-server'),
    stopServer: () => ipcRenderer.invoke('detection:stop-server'),
    getStatus: () => ipcRenderer.invoke('detection:get-status')
  },
  // --- 结束 ---

  // --- 共享内存/Named Pipe 高性能通信 API ---
  shm: {
    connect: () => ipcRenderer.invoke('shm-connect'),
    disconnect: () => ipcRenderer.invoke('shm-disconnect'),
    status: () => ipcRenderer.invoke('shm-status'),
    detect: (data: { jpegData: Uint8Array; config?: Record<string, unknown> }) =>
      ipcRenderer.invoke('shm-detect', data)
  },
  // --- 结束 ---

  // --- Pipe 服务器管理 API ---
  pipeServer: {
    start: (pythonProjectPath: string) =>
      ipcRenderer.invoke('pipe-server-start', pythonProjectPath),
    stop: () => ipcRenderer.invoke('pipe-server-stop'),
    getStatus: () => ipcRenderer.invoke('pipe-server-status'),
    onStatusChanged: (callback: (status: string) => void) => {
      const listener = (_event: IpcRendererEvent, status: string): void => callback(status)
      ipcRenderer.on('pipe-server-status', listener)
      return () => {
        ipcRenderer.removeListener('pipe-server-status', listener)
      }
    }
  },
  // --- 结束 ---

  // --- UDP 图传视频流 API ---
  udpStream: {
    start: (config: { host: string; port: number; bufferSize: number; codec: string }) =>
      ipcRenderer.invoke('udp-stream-start', config),
    stop: () => ipcRenderer.invoke('udp-stream-stop'),
    getStatus: () => ipcRenderer.invoke('udp-stream-status'),
    onFrame: (callback: (frameData: UdpFrameData) => void) => {
      const listener = (_event: IpcRendererEvent, frameData: UdpFrameData): void =>
        callback(frameData)
      ipcRenderer.on('udp-stream-frame', listener)
      return () => {
        ipcRenderer.removeListener('udp-stream-frame', listener)
      }
    },
    onError: (callback: (error: string) => void) => {
      const listener = (_event: IpcRendererEvent, error: string): void => callback(error)
      ipcRenderer.on('udp-stream-error', listener)
      return () => {
        ipcRenderer.removeListener('udp-stream-error', listener)
      }
    }
  },
  // --- 结束 ---

  // --- WebRTC 信令服务器 API ---
  startSignalingServer: () => ipcRenderer.invoke('start-signaling-server'),
  stopSignalingServer: () => ipcRenderer.invoke('stop-signaling-server'),

  // --- 车辆物理配置 API ---
  readVehiclePhysicsConfig: (vehicleId: string) =>
    ipcRenderer.invoke('vehicle-physics:read', vehicleId),
  listVehiclePhysicsConfigs: () => ipcRenderer.invoke('vehicle-physics:list'),
  // --- 结束 ---

  onSignalingStatus: (
    callback: (data: { status: string; address?: string; clients?: number }) => void
  ) => {
    const listener = (
      _event: IpcRendererEvent,
      data: { status: string; address?: string; clients?: number }
    ): void => callback(data)
    ipcRenderer.on('signaling-status', listener)
    return () => {
      ipcRenderer.removeListener('signaling-status', listener)
    }
  },
  onSignalingOffer: (
    callback: (data: { clientId: string; offer: RTCSessionDescriptionInit }) => void
  ) => {
    const listener = (
      _event: IpcRendererEvent,
      data: { clientId: string; offer: RTCSessionDescriptionInit }
    ): void => callback(data)
    ipcRenderer.on('signaling-offer', listener)
    return () => {
      ipcRenderer.removeListener('signaling-offer', listener)
    }
  },
  sendSignalingAnswer: (clientId: string, answer: RTCSessionDescriptionInit) =>
    ipcRenderer.send('signaling-answer', { clientId, answer }),
  sendSignalingCandidate: (clientId: string, candidate: RTCIceCandidateInit) =>
    ipcRenderer.send('signaling-candidate', { clientId, candidate }),
  // --- 结束 ---

  // --- MQTT API ---
  mqtt: {
    connect: (config: {
      brokerUrl: string
      clientId?: string
      username?: string
      password?: string
      topics?: string[]
    }) => ipcRenderer.invoke('mqtt-connect', config),
    disconnect: () => ipcRenderer.invoke('mqtt-disconnect'),
    publish: (data: {
      topic: string
      messageType: string
      payload: object
      qos?: 0 | 1 | 2
      retain?: boolean
    }) => ipcRenderer.invoke('mqtt-publish', data),
    publishRaw: (data: { topic: string; message: string; qos?: 0 | 1 | 2; retain?: boolean }) =>
      ipcRenderer.invoke('mqtt-publish-raw', data),
    subscribe: (topics: string | string[]) => ipcRenderer.invoke('mqtt-subscribe', topics),
    unsubscribe: (topics: string | string[]) => ipcRenderer.invoke('mqtt-unsubscribe', topics),
    getStatus: () => ipcRenderer.invoke('mqtt-get-status'),
    onStatus: (callback: (data: { status: string; connected: boolean }) => void) => {
      const listener = (
        _event: IpcRendererEvent,
        data: { status: string; connected: boolean }
      ): void => callback(data)
      ipcRenderer.on('mqtt-status', listener)
      return () => {
        ipcRenderer.removeListener('mqtt-status', listener)
      }
    },
    onMessage: (
      callback: (data: {
        topic: string
        messageType: string
        data: object | string
        raw: string
        timestamp: number
        parseSuccess?: boolean
      }) => void
    ) => {
      const listener = (
        _event: IpcRendererEvent,
        data: {
          topic: string
          messageType: string
          data: object | string
          raw: string
          timestamp: number
          parseSuccess?: boolean
        }
      ): void => callback(data)
      ipcRenderer.on('mqtt-message', listener)
      return () => {
        ipcRenderer.removeListener('mqtt-message', listener)
      }
    },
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
    ) => {
      const listener = (_event: IpcRendererEvent, data: Parameters<typeof callback>[0]): void =>
        callback(data)
      ipcRenderer.on('mqtt-robot-status', listener)
      return () => {
        ipcRenderer.removeListener('mqtt-robot-status', listener)
      }
    },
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
    ) => {
      const listener = (_event: IpcRendererEvent, data: Parameters<typeof callback>[0]): void =>
        callback(data)
      ipcRenderer.on('mqtt-detection-list', listener)
      return () => {
        ipcRenderer.removeListener('mqtt-detection-list', listener)
      }
    },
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
    ) => {
      const listener = (_event: IpcRendererEvent, data: Parameters<typeof callback>[0]): void =>
        callback(data)
      ipcRenderer.on('mqtt-radar-data', listener)
      return () => {
        ipcRenderer.removeListener('mqtt-radar-data', listener)
      }
    },
    onHeartbeat: (
      callback: (data: { clientId: string; timestamp: number; version: string }) => void
    ) => {
      const listener = (_event: IpcRendererEvent, data: Parameters<typeof callback>[0]): void =>
        callback(data)
      ipcRenderer.on('mqtt-heartbeat', listener)
      return () => {
        ipcRenderer.removeListener('mqtt-heartbeat', listener)
      }
    },
    // 本地 Broker API
    startLocalBroker: (port: number) => ipcRenderer.invoke('mqtt-start-local-broker', port),
    stopLocalBroker: () => ipcRenderer.invoke('mqtt-stop-local-broker'),
    getLocalBrokerStatus: () => ipcRenderer.invoke('mqtt-get-local-broker-status'),
    onLocalBrokerStatus: (callback: (data: { status: string; port: number }) => void) => {
      const listener = (_event: IpcRendererEvent, data: { status: string; port: number }): void =>
        callback(data)
      ipcRenderer.on('mqtt-broker-status', listener)
      return () => {
        ipcRenderer.removeListener('mqtt-broker-status', listener)
      }
    }
  },
  // --- 结束 ---

  // --- 新增: 为渲染器提供安全的随机字节 ---
  getRandomBytes: (size: number) => {
    return Uint8Array.from(crypto.randomBytes(size))
  },

  // --- 新增: 比赛状态控制 ---
  setMatchStatus: (status: 'waiting' | 'technical_pause' | 'paused' | 'running') =>
    ipcRenderer.send('set-match-status', status),
  onMatchStatusChanged: (
    callback: (status: 'waiting' | 'technical_pause' | 'paused' | 'running') => void
  ) => {
    const listener = (_event: IpcRendererEvent, status: string): void => callback(status as any)
    ipcRenderer.on('match-status-changed', listener)
    return () => {
      ipcRenderer.removeListener('match-status-changed', listener)
    }
  },

  // --- HUD 模板管理 API ---
  hud: {
    getTemplates: () => ipcRenderer.invoke('hud:get-templates'),
    saveTemplate: (filename: string, content: string) =>
      ipcRenderer.invoke('hud:save-template', filename, content),
    updateTemplateTitle: (id: string, newTitle: string) =>
      ipcRenderer.invoke('hud:update-template-title', id, newTitle),
    deleteTemplate: (id: string) => ipcRenderer.invoke('hud:delete-template', id),
    onTemplateChanged: (callback: (data: { eventType: string; filename: string }) => void) => {
      const listener = (
        _event: IpcRendererEvent,
        data: { eventType: string; filename: string }
      ): void => callback(data)
      ipcRenderer.on('hud:template-changed', listener)
      return () => {
        ipcRenderer.removeListener('hud:template-changed', listener)
      }
    }
  },
  // --- 结束 ---

  // --- Dashboard 界面配置管理 API ---
  dashboardConfig: {
    list: () => ipcRenderer.invoke('dashboard-config:list'),
    load: (filename: string) => ipcRenderer.invoke('dashboard-config:load', filename),
    save: (filename: string, content: string) =>
      ipcRenderer.invoke('dashboard-config:save', filename, content),
    delete: (filename: string) => ipcRenderer.invoke('dashboard-config:delete', filename),
    checkPanelUsage: (panelId: string) =>
      ipcRenderer.invoke('dashboard-config:check-panel-usage', panelId)
  },
  // --- 结束 ---

  // --- 固定图形管理 API ---
  graphic: {
    getAllCategories: () => ipcRenderer.invoke('graphic:get-all-categories'),
    getList: () => ipcRenderer.invoke('graphic:get-list'),
    save: (filename: string, content: string) =>
      ipcRenderer.invoke('graphic:save', filename, content),
    delete: (filename: string) => ipcRenderer.invoke('graphic:delete', filename),
    rename: (oldName: string, newName: string) =>
      ipcRenderer.invoke('graphic:rename', oldName, newName)
  },
  // --- 结束 ---

  // --- 新增: 地形数据保存 API ---
  saveTerrainData: (data: unknown) => ipcRenderer.invoke('save-terrain-data', data),
  loadTerrainData: () => ipcRenderer.invoke('terrain-data-load'),
  // --- 结束 ---

  // --- 地图配置管理 API ---
  mapConfig: {
    list: () => ipcRenderer.invoke('map-config-list'),
    load: (filename: string) => ipcRenderer.invoke('map-config-load', filename),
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
    }) => ipcRenderer.invoke('map-config-save', data),
    delete: (filename: string) => ipcRenderer.invoke('map-config-delete', filename)
  },
  // --- 结束 ---

  // --- 窗口控制方法 ---
  minimize: () => ipcRenderer.send('window-minimize'),
  maximize: () => ipcRenderer.send('window-maximize'),
  close: () => ipcRenderer.send('window-close'),
  onMaximizedStateChanged: (callback: (isMaximized: boolean) => void) => {
    const listener = (_event: IpcRendererEvent, isMaximized: boolean): void => callback(isMaximized)
    ipcRenderer.on('window-maximized-state', listener)
    return () => {
      ipcRenderer.removeListener('window-maximized-state', listener)
    }
  }
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
    // Expose a small secureRandom API that returns a Uint8Array —
    // this runs in preload (Node) and is safe to call from renderer.
    contextBridge.exposeInMainWorld('secureRandom', {
      getRandomValues: (size: number) => {
        const buf = crypto.randomBytes(size)
        return Uint8Array.from(buf)
      }
    })
    // Expose Buffer for crypto-shim compatibility
    contextBridge.exposeInMainWorld('BufferPolyfill', Buffer)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore - define in dts
  window.electron = electronAPI
  // @ts-ignore - define in dts
  window.api = api
  // @ts-ignore - expose secureRandom to renderer
  window.secureRandom = {
    getRandomValues: (size: number) => {
      const buf = crypto.randomBytes(size)
      return Uint8Array.from(buf)
    }
  }
  // @ts-ignore - expose Buffer to renderer
  window.BufferPolyfill = Buffer
}

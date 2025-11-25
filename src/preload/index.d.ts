import { ElectronAPI } from '@electron-toolkit/preload'

export interface RobotTelemetry {
  battery: number
  x: number
  y: number
  heading: number
  timestamp: number
}

export interface RobotAPI {
  selectDirectory: () => Promise<string>
  selectFile: () => Promise<string>
  startPythonServer: (pythonProjectPath: string) => Promise<{ success: boolean }>
  onPythonServerStatus: (callback: (status: string) => void) => () => void
  getPythonProjectPath: () => Promise<string | undefined>
  Buffer: typeof Buffer // <--- 新增
  sendRobotCommand: (cmd: string, payload?: unknown) => void
  invokeRobot: (method: string, ...args: unknown[]) => Promise<unknown>
  onTelemetry: (callback: (data: RobotTelemetry) => void) => () => void

  // --- 新增: 边界框数据持久化 API ---
  getBoundaryCorners: () => Promise<{ x: number; y: number }[] | undefined>
  setBoundaryCorners: (corners: { x: number; y: number }[]) => void
  // --- 结束 ---

  // --- 准星配置持久化 API ---
  getCrosshairPresets: () => Promise<Array<{ name: string; config: Record<string, unknown> }>>
  saveCrosshairPreset: (preset: { name: string; config: Record<string, unknown> }) => void
  deleteCrosshairPreset: (presetName: string) => void
  // --- 结束 ---

  getAppInfo: () => Promise<{ name: string; version: string }>
  getRobotTypes: () => Promise<string[]>
  setF11Shortcut: (enabled: boolean) => void
  logWorkerMessage: (message: string) => void // 新增
  getRandomBytes: (size: number) => Buffer // 新增, 用于 WebRTC shim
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
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: RobotAPI
    secureRandom: { getRandomValues: (size: number) => Uint8Array }
  }
}

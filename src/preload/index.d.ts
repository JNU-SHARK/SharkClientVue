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
  onMatchStatusChanged: (callback: (status: 'waiting' | 'technical_pause' | 'paused' | 'running') => void) => () => void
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
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: RobotAPI
    secureRandom: { getRandomValues: (size: number) => Uint8Array }
  }
}

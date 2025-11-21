import { ElectronAPI } from '@electron-toolkit/preload'

export interface RobotTelemetry {
  battery: number
  x: number
  y: number
  heading: number
  timestamp: number
}

export interface RobotAPI {
  Buffer: typeof Buffer // <--- 新增
  sendRobotCommand: (cmd: string, payload?: unknown) => void
  invokeRobot: (method: string, ...args: unknown[]) => Promise<unknown>
  onTelemetry: (callback: (data: RobotTelemetry) => void) => () => void

  // --- 新增: 边界框数据持久化 API ---
  getBoundaryCorners: () => Promise<{ x: number; y: number }[] | undefined>
  setBoundaryCorners: (corners: { x: number; y: number }[]) => void
  // --- 结束 ---

  getAppInfo: () => Promise<{ name: string; version: string }>
  getRobotTypes: () => Promise<string[]>
  setF11Shortcut: (enabled: boolean) => void
  logWorkerMessage: (message: string) => void // 新增
  getRandomBytes: (size: number) => Buffer // 新增, 用于 WebRTC shim
  reload: () => void
  minimize: () => void
  maximize: () => void
  close: () => void
  onMaximizedStateChanged: (callback: (isMaximized: boolean) => void) => () => void
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: RobotAPI
  }
}

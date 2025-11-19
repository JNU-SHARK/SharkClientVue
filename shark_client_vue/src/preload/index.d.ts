import { ElectronAPI } from '@electron-toolkit/preload'

export interface RobotTelemetry {
  battery: number
  x: number
  y: number
  heading: number
  timestamp: number
}

export interface RobotAPI {
  sendRobotCommand: (cmd: string, payload?: any) => void
  invokeRobot: (method: string, ...args: any[]) => Promise<any>
  onTelemetry: (callback: (data: RobotTelemetry) => void) => () => void
  getAppInfo: () => Promise<{ name: string; version: string }>
  getRobotTypes: () => Promise<string[]>
  setF11Shortcut: (enabled: boolean) => void
  logWorkerMessage: (message: string) => void // 新增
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

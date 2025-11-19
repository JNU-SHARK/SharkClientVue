import { ElectronAPI } from '@electron-toolkit/preload'

declare global {
  interface RobotTelemetry {
    battery: number
    x: number
    y: number
    heading: number
    timestamp: number
  }

  interface RobotAPI {
    sendRobotCommand: (cmd: string, payload?: any) => void
    invokeRobot: (method: string, ...args: any[]) => Promise<any>
    startTelemetry: () => void
    onTelemetry: (cb: (data: RobotTelemetry) => void) => () => void
  }

  interface Window {
    electron: ElectronAPI
    api: RobotAPI
  }
}

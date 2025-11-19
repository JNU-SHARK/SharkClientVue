import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

// Custom APIs for renderer
const api = {
  sendRobotCommand: (cmd: string, payload?: any) => {
    ipcRenderer.send('robot-command', { cmd, payload })
  },
  invokeRobot: (method: string, ...args: any[]) => {
    return ipcRenderer.invoke('robot-invoke', method, ...args)
  },
  startTelemetry: () => {
    // 如果需要特殊信号去触发主进程启动 telemetry，可实现对应 channel
    ipcRenderer.send('start-telemetry')
  },
  onTelemetry: (cb: (data: any) => void) => {
    const listener = (_: any, data: any) => cb(data)
    ipcRenderer.on('robot-telemetry', listener)
    return () => {
      ipcRenderer.removeListener('robot-telemetry', listener)
    }
  }
}

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}

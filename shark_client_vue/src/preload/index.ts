import { contextBridge, ipcRenderer, IpcRendererEvent } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import { RobotAPI, RobotTelemetry } from './index.d'

const api: RobotAPI = {
  sendRobotCommand: (cmd: string, payload?: any) => {
    ipcRenderer.send('robot-command', { cmd, payload })
  },
  invokeRobot: (method: string, ...args: any[]) => {
    return ipcRenderer.invoke('robot-invoke', method, ...args)
  },
  onTelemetry: (callback: (data: RobotTelemetry) => void) => {
    const listener = (_event: IpcRendererEvent, data: RobotTelemetry) => callback(data)
    ipcRenderer.on('robot-telemetry', listener)
    // 返回一个清理函数
    return () => {
      ipcRenderer.removeListener('robot-telemetry', listener)
    }
  },

  // --- 新增: 获取应用信息的方法 ---
  getAppInfo: () => ipcRenderer.invoke('get-app-info'),

  // --- 新增: 获取机器人列表 ---
  getRobotTypes: () => ipcRenderer.invoke('get-robot-types'),

  // --- F11 快捷键控制 ---
  setF11Shortcut: (enabled: boolean) => ipcRenderer.send('set-f11-shortcut', enabled),

  // --- 新增: 从 Worker 记录消息到主进程 ---
  logWorkerMessage: (message: string) => ipcRenderer.send('log-worker-message', message),

  // --- 新增: 重载方法 ---
  reload: () => ipcRenderer.send('reload-window'),

  // --- 窗口控制方法 ---
  minimize: () => ipcRenderer.send('window-minimize'),
  maximize: () => ipcRenderer.send('window-maximize'),
  close: () => ipcRenderer.send('window-close'),
  onMaximizedStateChanged: (callback: (isMaximized: boolean) => void) => {
    const listener = (_event: IpcRendererEvent, isMaximized: boolean) => callback(isMaximized)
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
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}

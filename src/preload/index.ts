import { contextBridge, ipcRenderer, IpcRendererEvent } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import { RobotAPI, RobotTelemetry } from './index.d'
import * as crypto from 'crypto'
import { Buffer } from 'buffer' // <--- 新增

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

  // --- 新增: 暴露 Buffer 给渲染器 ---
  Buffer,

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

  // --- 准星配置持久化 API ---
  getCrosshairPresets: () => ipcRenderer.invoke('get-crosshair-presets'),
  saveCrosshairPreset: (preset: { name: string; config: Record<string, unknown> }) =>
    ipcRenderer.send('save-crosshair-preset', preset),
  deleteCrosshairPreset: (presetName: string) =>
    ipcRenderer.send('delete-crosshair-preset', presetName),
  // --- 结束 ---

  // --- 新增: 获取应用信息的方法 ---
  getAppInfo: () => ipcRenderer.invoke('get-app-info'),

  // --- 新增: 获取机器人列表 ---
  getRobotTypes: () => ipcRenderer.invoke('get-robot-types'),

  // --- F11 快捷键控制 ---
  setF11Shortcut: (enabled: boolean) => ipcRenderer.send('set-f11-shortcut', enabled),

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

  // --- 新增: 为渲染器提供安全的随机字节 ---
  getRandomBytes: (size: number) => {
    return crypto.randomBytes(size)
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
}

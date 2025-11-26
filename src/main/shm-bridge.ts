/**
 * 共享内存桥接模块 - Electron 主进程端
 *
 * 跨平台支持：
 * - Windows: Named Pipe (\\.\pipe\SharkVisionLite_Pipe)
 * - Linux/macOS: Unix Domain Socket (/tmp/sharkvision.sock)
 *
 * Named Pipe / Unix Socket 在本地通信时性能接近共享内存，且不需要原生编译
 */

import * as net from 'net'
import { ipcMain, BrowserWindow } from 'electron'
import { existsSync, unlinkSync } from 'fs'
import { spawn, ChildProcess, spawnSync } from 'child_process'
import { join } from 'path'

// 跨平台常量
const IS_WINDOWS = process.platform === 'win32'
const PIPE_NAME = IS_WINDOWS ? '\\\\.\\pipe\\SharkVisionLite_Pipe' : '/tmp/sharkvision.sock'

interface DetectionResult {
  success: boolean
  detections: Array<{
    bbox: [number, number, number, number]
    class_name: string
    confidence: number
    team?: string
  }>
  armor_count: number
  car_count: number
  total_count: number
  inference_time: number
  pipe_read_time?: number
  pipe_write_time?: number
}

/**
 * Named Pipe 客户端 - 连接到 Python 服务器
 */
class PipeClient {
  private socket: net.Socket | null = null
  private connected = false
  private frameId = 0
  private pendingResolve: ((result: DetectionResult) => void) | null = null
  private pendingReject: ((error: Error) => void) | null = null
  private pendingTimeout: NodeJS.Timeout | null = null
  private receiveBuffer = Buffer.alloc(0)

  /**
   * 连接到 Named Pipe 服务器
   */
  async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.socket = net.createConnection(PIPE_NAME, () => {
        this.connected = true
        console.log('[SHM-Bridge] Connected to Named Pipe server')
        resolve()
      })

      this.socket.on('error', (err) => {
        console.error('[SHM-Bridge] Pipe error:', err.message)
        if (this.pendingReject) {
          this.pendingReject(new Error(`Pipe error: ${err.message}`))
          this.pendingResolve = null
          this.pendingReject = null
        }
        if (!this.connected) {
          reject(err)
        }
        this.connected = false
      })

      this.socket.on('close', () => {
        console.log('[SHM-Bridge] Pipe connection closed')
        if (this.pendingReject) {
          this.pendingReject(new Error('Pipe connection closed'))
          this.pendingResolve = null
          this.pendingReject = null
        }
        this.connected = false
      })

      this.socket.on('data', (data) => {
        this.handleData(data)
      })

      // 超时
      setTimeout(() => {
        if (!this.connected) {
          reject(new Error('Connection timeout'))
        }
      }, 5000)
    })
  }

  /**
   * 处理接收到的数据
   */
  private handleData(data: Buffer): void {
    // 累积数据
    this.receiveBuffer = Buffer.concat([this.receiveBuffer, data])

    // 尝试解析完整消息
    while (this.receiveBuffer.length >= 4) {
      const messageLength = this.receiveBuffer.readUInt32LE(0)

      if (this.receiveBuffer.length >= 4 + messageLength) {
        const messageData = this.receiveBuffer.slice(4, 4 + messageLength)
        this.receiveBuffer = this.receiveBuffer.slice(4 + messageLength)

        try {
          const result = JSON.parse(messageData.toString('utf8')) as DetectionResult
          if (this.pendingResolve) {
            if (this.pendingTimeout) {
              clearTimeout(this.pendingTimeout)
              this.pendingTimeout = null
            }
            this.pendingResolve(result)
            this.pendingResolve = null
            this.pendingReject = null
          }
        } catch (e) {
          console.error('[SH-Bridge] Failed to parse result:', e)
        }
      } else {
        break // 等待更多数据
      }
    }
  }

  /**
   * 发送 JPEG 帧并等待结果
   * @param jpegData JPEG 格式的帧数据
   * @param config 检测配置
   */
  async sendJpegFrame(
    jpegData: Buffer,
    config: {
      armorConf?: number
      carConf?: number
      iouThreshold?: number
      maxSize?: number
    } = {}
  ): Promise<DetectionResult> {
    if (!this.socket || !this.connected) {
      throw new Error('Not connected to pipe server')
    }

    return new Promise((resolve, reject) => {
      this.pendingResolve = resolve
      this.pendingReject = reject

      const startTime = performance.now()

      // 构建消息: [总长度(4)] [header(16)] [config_json] [jpeg_data]
      // Header: magic(4) + frameId(8) + configLen(4) = 16 bytes
      const configJson = JSON.stringify({
        armor_conf: config.armorConf ?? 0.25,
        car_conf: config.carConf ?? 0.25,
        iou_threshold: config.iouThreshold ?? 0.45,
        max_size: config.maxSize ?? 640
      })
      const configBuffer = Buffer.from(configJson, 'utf8')

      const headerSize = 16
      const header = Buffer.alloc(headerSize)
      header.write('SVLJ', 0, 4, 'ascii') // SVLJ = JPEG mode
      header.writeBigUInt64LE(BigInt(++this.frameId), 4)
      header.writeUInt32LE(configBuffer.length, 12)

      // 总消息长度
      const totalLength = headerSize + configBuffer.length + jpegData.length
      const lengthBuffer = Buffer.alloc(4)
      lengthBuffer.writeUInt32LE(totalLength, 0)

      // 发送
      this.socket!.write(lengthBuffer)
      this.socket!.write(header)
      this.socket!.write(configBuffer)
      this.socket!.write(jpegData)

      const writeTime = performance.now()
      if (this.frameId % 30 === 0) {
        console.log(
          `[SHM-Bridge] Frame ${this.frameId} sent (JPEG ${(jpegData.length / 1024).toFixed(1)}KB), write time: ${(writeTime - startTime).toFixed(2)}ms`
        )
      }

      // 超时
      this.pendingTimeout = setTimeout(() => {
        if (this.pendingReject) {
          const rejector = this.pendingReject
          this.pendingResolve = null
          this.pendingReject = null
          this.pendingTimeout = null
          rejector(new Error('Detection timeout'))
        }
      }, 2000) // 2秒超时
    })
  }

  /**
   * 断开连接
   */
  disconnect(): void {
    if (this.socket) {
      this.socket.destroy()
      this.socket = null
    }
    this.connected = false
  }

  isConnected(): boolean {
    return this.connected
  }
}

// 全局客户端实例
let pipeClient: PipeClient | null = null

/**
 * 初始化共享内存/Named Pipe IPC 处理器
 */
export function initShmBridge(_mainWindow: BrowserWindow): void {
  console.log('[SHM-Bridge] Initializing...')

  // 连接到 Pipe 服务器
  ipcMain.handle('shm-connect', async () => {
    try {
      if (pipeClient && pipeClient.isConnected()) {
        return { success: true, message: 'Already connected' }
      }

      pipeClient = new PipeClient()
      await pipeClient.connect()
      return { success: true, message: 'Connected to pipe server' }
    } catch (error) {
      console.error('[SHM-Bridge] Connect failed:', error)
      return { success: false, error: String(error) }
    }
  })

  // 断开连接
  ipcMain.handle('shm-disconnect', async () => {
    if (pipeClient) {
      pipeClient.disconnect()
      pipeClient = null
    }
    return { success: true }
  })

  // 检查连接状态
  ipcMain.handle('shm-status', () => {
    return {
      connected: pipeClient?.isConnected() ?? false
    }
  })

  // 发送 JPEG 帧数据进行检测
  ipcMain.handle(
    'shm-detect',
    async (
      _event,
      data: {
        jpegData: Uint8Array
        config?: {
          armorConf?: number
          carConf?: number
          iouThreshold?: number
          maxSize?: number
        }
      }
    ) => {
      if (!pipeClient || !pipeClient.isConnected()) {
        return { success: false, error: 'Not connected to pipe server' }
      }

      try {
        const startTime = performance.now()
        const result = await pipeClient.sendJpegFrame(Buffer.from(data.jpegData), data.config ?? {})
        const totalTime = performance.now() - startTime

        return {
          ...result,
          clientTotalTime: totalTime
        }
      } catch (error) {
        console.error('[SHM-Bridge] Detection failed:', error)
        return { success: false, error: String(error) }
      }
    }
  )

  console.log('[SHM-Bridge] IPC handlers registered')
}

/**
 * 清理资源
 */
export function cleanupShmBridge(): void {
  if (pipeClient) {
    pipeClient.disconnect()
    pipeClient = null
  }
  stopPipeServer()
  console.log('[SHM-Bridge] Cleaned up')
}

// ==================== Pipe 服务器进程管理 ====================
let pipeServerProcess: ChildProcess | null = null
let pipeServerStatus: 'stopped' | 'starting' | 'running' | 'error' = 'stopped'
let mainWindowRef: BrowserWindow | null = null

/**
 * 广播 Pipe 服务器状态到渲染进程
 */
function broadcastPipeServerStatus(status: typeof pipeServerStatus): void {
  pipeServerStatus = status
  if (mainWindowRef && !mainWindowRef.isDestroyed()) {
    try {
      mainWindowRef.webContents.send('pipe-server-status', status)
    } catch {
      console.warn('[SHM-Bridge] Failed to broadcast pipe server status')
    }
  }
}

/**
 * 启动 Pipe 服务器
 * @param pythonProjectPath SharkVisionLiteServer 项目路径
 */
export function startPipeServer(pythonProjectPath: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (pipeServerProcess) {
      console.log('[SHM-Bridge] Pipe server already running')
      resolve(true)
      return
    }

    if (!pythonProjectPath || !existsSync(pythonProjectPath)) {
      console.error('[SHM-Bridge] Invalid Python project path:', pythonProjectPath)
      broadcastPipeServerStatus('error')
      resolve(false)
      return
    }

    const serverScript = join(pythonProjectPath, 'shared_memory', 'pipe_server.py')
    if (!existsSync(serverScript)) {
      console.error('[SHM-Bridge] Pipe server script not found:', serverScript)
      broadcastPipeServerStatus('error')
      resolve(false)
      return
    }

    console.log('[SHM-Bridge] Starting Pipe server...')
    console.log('[SHM-Bridge] Script path:', serverScript)
    broadcastPipeServerStatus('starting')

    // Linux 清理旧的 Unix Socket 文件
    if (!IS_WINDOWS && existsSync(PIPE_NAME)) {
      try {
        unlinkSync(PIPE_NAME)
        console.log('[SHM-Bridge] Cleaned up old Unix socket')
      } catch (e) {
        console.warn('[SHM-Bridge] Failed to clean up old socket:', e)
      }
    }

    // 构建 Python 可执行文件路径
    const pythonExecutable = IS_WINDOWS
      ? join(pythonProjectPath, '.venv', 'Scripts', 'python.exe')
      : join(pythonProjectPath, '.venv', 'bin', 'python')

    if (!existsSync(pythonExecutable)) {
      console.error('[SHM-Bridge] Python executable not found:', pythonExecutable)
      broadcastPipeServerStatus('error')
      resolve(false)
      return
    }

    try {
      pipeServerProcess = spawn(pythonExecutable, [serverScript], {
        cwd: pythonProjectPath,
        stdio: ['ignore', 'pipe', 'pipe'],
        shell: false,
        env: { ...process.env, PYTHONUNBUFFERED: '1' }
      })

      let serverReady = false
      const startupTimeout = setTimeout(() => {
        if (!serverReady) {
          console.error('[SHM-Bridge] Pipe server startup timeout')
          stopPipeServer()
          broadcastPipeServerStatus('error')
          resolve(false)
        }
      }, 30000)

      pipeServerProcess.stdout?.on('data', (data) => {
        const msg = data.toString('utf8').trim()
        console.log('[Pipe Server]', msg)

        // 检测服务器就绪消息
        if (msg.includes('PIPE_SERVER_READY')) {
          console.log('[SHM-Bridge] Pipe server is ready')
          serverReady = true
          clearTimeout(startupTimeout)
          broadcastPipeServerStatus('running')
          resolve(true)
        }
      })

      pipeServerProcess.stderr?.on('data', (data) => {
        const msg = data.toString('utf8').trim()
        console.error('[Pipe Server Error]', msg)
      })

      pipeServerProcess.on('error', (error) => {
        console.error('[SHM-Bridge] Pipe server process error:', error.message)
        clearTimeout(startupTimeout)
        broadcastPipeServerStatus('error')
        resolve(false)
      })

      pipeServerProcess.on('close', (code) => {
        console.log(`[SHM-Bridge] Pipe server exited with code: ${code}`)
        pipeServerProcess = null
        if (!serverReady) {
          clearTimeout(startupTimeout)
          broadcastPipeServerStatus('error')
          resolve(false)
        } else {
          broadcastPipeServerStatus('stopped')
        }
      })

      if (pipeServerProcess.pid) {
        console.log('[SHM-Bridge] Pipe server started, PID:', pipeServerProcess.pid)
      }
    } catch (error) {
      console.error('[SHM-Bridge] Failed to start Pipe server:', error)
      broadcastPipeServerStatus('error')
      resolve(false)
    }
  })
}

/**
 * 停止 Pipe 服务器
 */
export function stopPipeServer(): void {
  if (!pipeServerProcess) {
    return
  }

  console.log('[SHM-Bridge] Stopping Pipe server...')
  const pid = pipeServerProcess.pid

  // 断开客户端连接
  if (pipeClient) {
    pipeClient.disconnect()
    pipeClient = null
  }

  if (IS_WINDOWS && pid) {
    // Windows: 使用 taskkill
    try {
      const result = spawnSync('taskkill', ['/pid', pid.toString(), '/T', '/F'], {
        shell: true,
        windowsHide: true
      })
      if (result.error) {
        console.error('[SHM-Bridge] taskkill failed:', result.error)
        pipeServerProcess.kill('SIGKILL')
      }
    } catch (error) {
      console.error('[SHM-Bridge] taskkill exception:', error)
      try {
        pipeServerProcess.kill('SIGKILL')
      } catch {
        // ignore
      }
    }
  } else {
    // Linux/macOS: 使用 SIGTERM
    try {
      pipeServerProcess.kill('SIGTERM')
      setTimeout(() => {
        if (pipeServerProcess && !pipeServerProcess.killed) {
          pipeServerProcess.kill('SIGKILL')
        }
      }, 1000)
    } catch (error) {
      console.error('[SHM-Bridge] kill failed:', error)
    }
  }

  pipeServerProcess = null
  broadcastPipeServerStatus('stopped')

  // Linux: 清理 Unix Socket 文件
  if (!IS_WINDOWS && existsSync(PIPE_NAME)) {
    try {
      unlinkSync(PIPE_NAME)
    } catch {
      // ignore
    }
  }
}

/**
 * 获取 Pipe 服务器状态
 */
export function getPipeServerStatus(): { running: boolean; status: typeof pipeServerStatus } {
  return {
    running: pipeServerProcess !== null,
    status: pipeServerStatus
  }
}

/**
 * 注册 Pipe 服务器管理 IPC handlers
 */
export function initPipeServerIpc(mainWindow: BrowserWindow): void {
  mainWindowRef = mainWindow

  // 启动 Pipe 服务器
  ipcMain.handle('pipe-server-start', async (_event, pythonProjectPath: string) => {
    const success = await startPipeServer(pythonProjectPath)
    return { success, status: pipeServerStatus }
  })

  // 停止 Pipe 服务器
  ipcMain.handle('pipe-server-stop', () => {
    stopPipeServer()
    return { success: true }
  })

  // 获取 Pipe 服务器状态
  ipcMain.handle('pipe-server-status', () => {
    return getPipeServerStatus()
  })

  console.log('[SHM-Bridge] Pipe server IPC handlers registered')
}

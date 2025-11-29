import { app, shell, BrowserWindow, ipcMain, globalShortcut, protocol } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '/resources/SHARK.ico?asset'
import splash from '/resources/splash.html?asset'
import { readFileSync, writeFileSync, existsSync } from 'fs'
import yaml from 'js-yaml'
import { spawn, spawnSync, ChildProcess } from 'child_process'
import { initShmBridge, cleanupShmBridge, initPipeServerIpc, stopPipeServer } from './shm-bridge'
import { initUdpBridge, cleanupUdpBridge } from './udp-bridge'
import { initSignalingServer, cleanupSignalingServer } from './signaling-server'
import { initMqttService, cleanupMqttService } from './mqtt-service'

// --- GPU 崩溃修复: 添加命令行参数 ---
// 在 app.ready 之前配置，防止 GPU 进程崩溃
app.commandLine.appendSwitch('disable-gpu-sandbox')
app.commandLine.appendSwitch('disable-software-rasterizer')
app.commandLine.appendSwitch('disable-gpu-driver-bug-workarounds')
app.commandLine.appendSwitch('ignore-gpu-blocklist')
// 如果问题仍然存在，可以尝试完全禁用 GPU 加速（但会影响性能）
// app.disableHardwareAcceleration()
// --- 结束 ---

// --- 必须在 app.ready 之前注册自定义协议 ---
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'local-file',
    privileges: {
      bypassCSP: true,
      stream: true,
      supportFetchAPI: true,
      corsEnabled: true,
      standard: true,
      secure: true
    }
  }
])

// --- 新增: 简单的 JSON 文件存储 ---
const userDataPath = app.getPath('userData')
const settingsPath = join(userDataPath, 'settings.json')

function readSettings(): Record<string, unknown> {
  try {
    if (existsSync(settingsPath)) {
      return JSON.parse(readFileSync(settingsPath, 'utf-8'))
    }
  } catch (error) {
    console.error('Failed to read settings file:', error)
  }
  return {}
}

function writeSettings(data: Record<string, unknown>): void {
  try {
    writeFileSync(settingsPath, JSON.stringify(data, null, 2))
  } catch (error) {
    console.error('Failed to write settings file:', error)
  }
}
// --- 结束 ---

// --- 读取 package.json ---
const packageJson = JSON.parse(readFileSync(join(__dirname, '../../package.json'), 'utf8'))
const appVersion = packageJson.version
// --- 修改: 读取并解析机器人选项 YAML 文件 ---
const robotTypes = yaml.load(
  readFileSync(join(__dirname, '../../resources/RoboSelect.yaml'), 'utf8')
) as string[]

// --- 新增: 读取机器人配置文件 ---
interface RobotLevelConfig {
  maxHealth: number
  maxPower: number
  bufferEnergy: number
  capacitorMax: number
}

interface RobotTypeConfig {
  name: string
  maxLevel: number
  hasCapacitor: boolean
  levels: Record<number, RobotLevelConfig>
}

interface RobotMapping {
  type: string
  team: string
  number: number
}

interface RobotConfigFile {
  robotTypes: Record<string, RobotTypeConfig>
  robotMappings: Record<string, RobotMapping>
}

let robotConfig: RobotConfigFile | null = null
try {
  robotConfig = yaml.load(
    readFileSync(join(__dirname, '../../resources/RobotConfig.yaml'), 'utf8')
  ) as RobotConfigFile
  console.log('[Main] 机器人配置加载成功')
} catch (error) {
  console.error('[Main] 机器人配置加载失败:', error)
}
// --- 结束 ---

// --- 3D 模型预加载缓存 ---
interface ModelCache {
  gltfData: ArrayBuffer | null
  binData: ArrayBuffer | null
  loaded: boolean
  loading: boolean
}

const modelCache: ModelCache = {
  gltfData: null,
  binData: null,
  loaded: false,
  loading: false
}

/**
 * 预加载 3D 地图模型
 */
async function preloadMapModel(): Promise<void> {
  if (modelCache.loaded || modelCache.loading) {
    return
  }

  modelCache.loading = true
  console.log('[Main] 开始预加载 3D 地图模型...')

  try {
    const gltfPath = join(__dirname, '../../resources/models/map/rmuc2026.gltf')
    const binPath = join(__dirname, '../../resources/models/map/data.bin')

    // 并行读取两个文件
    const [gltfBuffer, binBuffer] = await Promise.all([
      existsSync(gltfPath)
        ? Promise.resolve(readFileSync(gltfPath))
        : Promise.resolve(null),
      existsSync(binPath)
        ? Promise.resolve(readFileSync(binPath))
        : Promise.resolve(null)
    ])

    if (gltfBuffer) {
      modelCache.gltfData = gltfBuffer.buffer.slice(
        gltfBuffer.byteOffset,
        gltfBuffer.byteOffset + gltfBuffer.byteLength
      )
      console.log('[Main] glTF 文件预加载成功，大小:', gltfBuffer.length, 'bytes')
    }

    if (binBuffer) {
      modelCache.binData = binBuffer.buffer.slice(
        binBuffer.byteOffset,
        binBuffer.byteOffset + binBuffer.byteLength
      )
      console.log('[Main] BIN 文件预加载成功，大小:', binBuffer.length, 'bytes')
    }

    modelCache.loaded = true
    console.log('[Main] 3D 地图模型预加载完成')
  } catch (error) {
    console.error('[Main] 3D 模型预加载失败:', error)
  } finally {
    modelCache.loading = false
  }
}
// --- 结束 ---

// --- Python 检测服务子进程管理 ---
// --- 新增: 选择本地文件/文件夹 ---
import { dialog } from 'electron'

ipcMain.handle('select-directory', async () => {
  const result = await dialog.showOpenDialog({
    properties: ['openDirectory']
  })
  if (result.canceled || !result.filePaths.length) return ''
  return result.filePaths[0]
})

ipcMain.handle('select-file', async () => {
  const result = await dialog.showOpenDialog({
    properties: ['openFile']
  })
  if (result.canceled || !result.filePaths.length) return ''
  return result.filePaths[0]
})

// 获取Python项目路径
ipcMain.handle('get-python-project-path', async () => {
  const settings = readSettings()
  return settings.pythonProjectPath as string | undefined
})
let pythonProcess: ChildProcess | null = null
const PYTHON_SERVER_PORT = 8000 // FastAPI 默认端口

function startPythonServer(pythonProjectPath: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (!pythonProjectPath || typeof pythonProjectPath !== 'string') {
      console.error('[Main] Invalid Python project path')
      resolve(false)
      return
    }
    console.log('[Main] Starting Python detection server (FastAPI)...')
    console.log('[Main] Python project path:', pythonProjectPath)
    console.log('[Main] Working directory exists:', existsSync(pythonProjectPath))

    try {
      // 使用真实的检测服务器（main.py），而非测试服务器
      const serverPath = join(pythonProjectPath, 'server', 'main.py')
      console.log('[Main] Server file:', serverPath)
      console.log('[Main] Server file exists:', existsSync(serverPath))

      if (!existsSync(serverPath)) {
        console.error('[Main] Server file not found:', serverPath)
        console.error('[Main] Please verify the path points to SharkVisionLiteServer root')
        resolve(false)
        return
      }

      // 使用虚拟环境中的 Python 启动 FastAPI 服务器
      // Windows: .venv\Scripts\python.exe, Linux/Mac: .venv/bin/python
      const pythonExecutable =
        process.platform === 'win32'
          ? join(pythonProjectPath, '.venv', 'Scripts', 'python.exe')
          : join(pythonProjectPath, '.venv', 'bin', 'python')

      pythonProcess = spawn(pythonExecutable, ['server/main.py'], {
        cwd: pythonProjectPath,
        stdio: ['ignore', 'pipe', 'pipe'],
        shell: false, // 直接调用 Python 可执行文件，不需要 shell
        windowsHide: true,
        env: { ...process.env, PYTHONUNBUFFERED: '1' }
      })

      let serverReady = false
      let startupTimeout: NodeJS.Timeout

      // Set startup timeout (30 seconds)
      startupTimeout = setTimeout(() => {
        if (!serverReady) {
          console.error('[Main] Python server startup timeout')
          stopPythonServer()
          resolve(false)
        }
      }, 30000)

      pythonProcess.stdout?.on('data', (data) => {
        const msg = data.toString().trim()
        console.log('[Python Server]', msg)

        // Detect server ready message
        if (
          msg.includes('Uvicorn running on http://127.0.0.1:8000') ||
          msg.includes('Application startup complete') ||
          msg.includes('INFO:     Application startup complete')
        ) {
          console.log('[Main] Python server fully started and listening')
          serverReady = true
          clearTimeout(startupTimeout)
          resolve(true)
        }
      })

      pythonProcess.stderr?.on('data', (data) => {
        const msg = data.toString().trim()
        console.error('[Python Server Error]', msg)

        // Also check stderr for startup messages (uvicorn may output to stderr)
        if (
          msg.includes('Uvicorn running on http://127.0.0.1:8000') ||
          msg.includes('Application startup complete')
        ) {
          console.log('[Main] Python server fully started and listening (stderr)')
          serverReady = true
          clearTimeout(startupTimeout)
          resolve(true)
        }
      })

      pythonProcess.on('error', (error) => {
        console.error('[Main] Python process failed to start:', error.message)
        clearTimeout(startupTimeout)
        resolve(false)
      })

      pythonProcess.on('close', (code) => {
        console.log(`[Main] Python server process exited, code: ${code}`)
        pythonProcess = null
        if (!serverReady) {
          clearTimeout(startupTimeout)
          resolve(false)
        }
      })

      if (pythonProcess.pid) {
        console.log('[Main] Python server started successfully, PID:', pythonProcess.pid)
      } else {
        console.log('[Main] Python server started (PID unknown)')
      }

      // Save path to settings file
      const settings = readSettings()
      settings.pythonProjectPath = pythonProjectPath
      writeSettings(settings)
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error)
      console.error('[Main] Failed to start Python server:', errorMessage)
      resolve(false)
    }
  })
}
// --- IPC handler to start server ---
ipcMain.handle('start-python-server', async (_event, pythonProjectPath: string) => {
  stopPythonServer()

  // Start server and wait for it to be fully ready
  const success = await startPythonServer(pythonProjectPath)

  if (success) {
    // Broadcast server status to all windows (only if window is not destroyed)
    if (mainWindow && !mainWindow.isDestroyed()) {
      try {
        mainWindow.webContents.send('python-server-status', 'running')
      } catch {
        console.warn('[Main] Failed to send server status (window may be destroyed)')
      }
    }
  }

  return { success }
})

function stopPythonServer(): void {
  if (pythonProcess) {
    console.log('[Main] Stopping Python detection server...')
    const pid = pythonProcess.pid

    // Broadcast server stop status (only if window is not destroyed)
    if (mainWindow && !mainWindow.isDestroyed()) {
      try {
        mainWindow.webContents.send('python-server-status', 'stopped')
      } catch {
        console.warn('[Main] Failed to send server status (window may be destroyed)')
      }
    }

    // On Windows use taskkill to force terminate process tree
    if (process.platform === 'win32' && pid) {
      try {
        // Use spawnSync for synchronous execution, ensure process is terminated before continuing
        const result = spawnSync('taskkill', ['/pid', pid.toString(), '/T', '/F'], {
          shell: true,
          windowsHide: true
        })

        if (result.error) {
          console.error('[Main] taskkill execution failed:', result.error)
          pythonProcess.kill('SIGKILL')
        } else {
          console.log('[Main] taskkill executed successfully, PID:', pid)
        }
      } catch (error) {
        console.error('[Main] taskkill exception:', error)
        try {
          pythonProcess.kill('SIGKILL')
        } catch (killError) {
          console.error('[Main] kill failed:', killError)
        }
      }
    } else {
      // Non-Windows platform use standard kill
      try {
        pythonProcess.kill('SIGTERM')
        // Wait a bit, if not terminated then force kill
        setTimeout(() => {
          if (pythonProcess && !pythonProcess.killed) {
            pythonProcess.kill('SIGKILL')
          }
        }, 1000)
      } catch (error) {
        console.error('[Main] kill failed:', error)
      }
    }

    pythonProcess = null
  }

  // Extra cleanup: try to kill Python process occupying port 8000
  if (process.platform === 'win32') {
    try {
      // Find process occupying port 8000
      const netstatResult = spawnSync('netstat', ['-ano'], {
        shell: true,
        encoding: 'utf8',
        windowsHide: true
      })

      if (netstatResult.stdout) {
        const lines = netstatResult.stdout.split('\n')
        for (const line of lines) {
          if (line.includes(':8000') && line.includes('LISTENING')) {
            const match = line.trim().split(/\s+/)
            const portPid = match[match.length - 1]
            if (portPid && /^\d+$/.test(portPid)) {
              console.log('[Main] Found process occupying port 8000, PID:', portPid)
              spawnSync('taskkill', ['/pid', portPid, '/F'], {
                shell: true,
                windowsHide: true
              })
              console.log('[Main] Cleaned up process on port 8000')
            }
          }
        }
      }
    } catch (error) {
      console.error('[Main] Port cleanup failed:', error)
    }
  }
}
// --- End ---

let splashWindow: BrowserWindow | null

function createSplashWindow(): void {
  splashWindow = new BrowserWindow({
    width: 450,
    height: 300,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    center: true,
    resizable: false,
    icon, // 新增: 为闪屏窗口设置图标
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    }
  })
  splashWindow.loadFile(splash)
  splashWindow.on('closed', () => {
    splashWindow = null
  })
}

let mainWindow: BrowserWindow | null = null
let isF11Enabled = false // 追踪 F11 是否启用

function createWindow(): void {
  // Create the browser window.
  mainWindow = new BrowserWindow({
    width: 900,
    height: 670,
    show: false,
    frame: false, // 移除原生窗口框架（包括标题栏）
    transparent: false, // 确保窗口不透明
    fullscreen: true, // 新增: 强制以全屏模式启动
    autoHideMenuBar: true,
    icon, // 修改: 确保图标在所有平台都生效
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true, // 启用上下文隔离
      nodeIntegration: false, // 禁用 Node.js 集成
      autoplayPolicy: 'no-user-gesture-required', // 新增: 禁用自动播放策略
      // GPU 相关配置，提高稳定性
      offscreen: false,
      enableWebSQL: false,
      webgl: true
    }
  })

  mainWindow.on('ready-to-show', () => {
    // 延迟关闭闪屏，确保权限请求完成
    setTimeout(() => {
      if (splashWindow) {
        splashWindow.close()
      }
      mainWindow?.show()
    }, 2000) // 至少显示2秒闪屏
  })

  // --- F11 Shortcut Control ---
  ipcMain.on('set-f11-shortcut', (_event, enabled: boolean) => {
    console.log('[Main] F11 shortcut request received:', enabled)
    isF11Enabled = enabled
    console.log('[Main] F11 state updated to:', isF11Enabled)
  })
  // --- End ---

  // --- 响应应用信息请求 ---
  ipcMain.handle('get-app-info', () => {
    return {
      name: 'SharkClient',
      version: appVersion
    }
  })
  // --- 新增: 响应机器人列表请求 ---
  ipcMain.handle('get-robot-types', () => {
    return robotTypes
  })
  // --- 结束 ---

  // --- 新增: 响应机器人配置请求 ---
  ipcMain.handle('get-robot-config', () => {
    return robotConfig
  })

  // 根据机器人名称获取配置
  ipcMain.handle('get-robot-config-by-name', (_event, robotName: string) => {
    if (!robotConfig) return null

    const mapping = robotConfig.robotMappings[robotName]
    if (!mapping) return null

    const typeConfig = robotConfig.robotTypes[mapping.type]
    if (!typeConfig) return null

    return {
      ...mapping,
      typeConfig
    }
  })
  // --- 结束 ---

  // --- 修改: 边界框数据持久化 IPC ---
  ipcMain.handle('get-boundary-corners', () => {
    const settings = readSettings()
    return settings.boundaryCorners
  })
  ipcMain.on('set-boundary-corners', (_event, corners) => {
    const settings = readSettings()
    settings.boundaryCorners = corners
    writeSettings(settings)
  })

  // --- 新增: 通用设置 API ---
  ipcMain.handle('get-setting', (_event, key: string) => {
    const settings = readSettings()
    return settings[key]
  })
  ipcMain.handle('save-setting', (_event, key: string, value: unknown) => {
    const settings = readSettings()
    settings[key] = value
    writeSettings(settings)
    return true
  })
  // --- 结束 ---

  // --- 新增: 获取3D模型文件的完整路径 ---
  ipcMain.handle('get-model-path', (_event, relativePath: string) => {
    try {
      const fullPath = join(__dirname, '../../resources', relativePath)
      console.log('[Main] 模型路径请求:', relativePath, '-> 完整路径:', fullPath)
      // 检查文件是否存在
      if (existsSync(fullPath)) {
        // 返回 app:// 协议的URL，使用已注册的自定义协议
        const appUrl = `app://${relativePath}`
        console.log('[Main] 返回模型URL:', appUrl)
        return appUrl
      } else {
        console.error('[Main] 模型文件不存在:', fullPath)
        return null
      }
    } catch (error) {
      console.error('[Main] 获取模型路径失败:', error)
      return null
    }
  })

  // --- 新增: 读取3D模型文件内容 ---
  ipcMain.handle('read-model-file', async (_event, relativePath: string) => {
    try {
      const fullPath = join(__dirname, '../../resources', relativePath)
      console.log('[Main] 读取模型文件:', fullPath)

      if (!existsSync(fullPath)) {
        console.error('[Main] 模型文件不存在:', fullPath)
        return null
      }

      const fileContent = readFileSync(fullPath)
      console.log('[Main] 模型文件读取成功，大小:', fileContent.length, 'bytes')

      // 返回 ArrayBuffer
      return fileContent.buffer.slice(
        fileContent.byteOffset,
        fileContent.byteOffset + fileContent.byteLength
      )
    } catch (error) {
      console.error('[Main] 读取模型文件失败:', error)
      return null
    }
  })
  // --- 结束 ---

  // --- 新增: 获取预加载的3D模型数据 ---
  ipcMain.handle('get-preloaded-model', async () => {
    // 如果还没加载完成，等待加载
    if (!modelCache.loaded && modelCache.loading) {
      console.log('[Main] 等待模型预加载完成...')
      // 最多等待 5 秒
      for (let i = 0; i < 50; i++) {
        await new Promise((resolve) => setTimeout(resolve, 100))
        if (modelCache.loaded) break
      }
    }

    if (!modelCache.loaded) {
      console.log('[Main] 模型未预加载，返回 null')
      return null
    }

    console.log('[Main] 返回预加载的模型数据')
    return {
      gltfData: modelCache.gltfData,
      binData: modelCache.binData
    }
  })

  ipcMain.handle('is-model-preloaded', () => {
    return modelCache.loaded
  })
  // --- 结束 ---

  // --- 准星配置持久化 IPC ---
  ipcMain.handle('get-crosshair-presets', () => {
    const settings = readSettings()
    return settings.crosshairPresets || []
  })
  ipcMain.on('save-crosshair-preset', (_event, preset) => {
    const settings = readSettings()
    if (!Array.isArray(settings.crosshairPresets)) {
      settings.crosshairPresets = []
    }
    ;(settings.crosshairPresets as Array<unknown>).push(preset)
    writeSettings(settings)
  })
  ipcMain.on('delete-crosshair-preset', (_event, presetName: string) => {
    const settings = readSettings()
    if (Array.isArray(settings.crosshairPresets)) {
      settings.crosshairPresets = (settings.crosshairPresets as Array<{ name: string }>).filter(
        (p) => p.name !== presetName
      )
      writeSettings(settings)
    }
  })
  // --- 结束 ---

  // --- 新增: 监听来自 Worker 的消息 ---
  ipcMain.on('log-worker-message', (_event, message: string) => {
    console.log('[From Worker via Renderer]:', message)
  })
  // --- 结束 ---

  // --- 新增: 读取本地视频文件 ---
  ipcMain.handle('read-video-file', async (_event, filePath: string) => {
    try {
      console.log('[Main] 读取视频文件:', filePath)
      const buffer = readFileSync(filePath)
      console.log('[Main] 文件大小:', buffer.length, 'bytes')
      return buffer.buffer
    } catch (error) {
      console.error('[Main] 读取文件失败:', error)
      throw error
    }
  })
  // --- 结束 ---

  // --- Python 检测服务 IPC ---
  ipcMain.handle('detection:start-server', async () => {
    if (!pythonProcess) {
      // 从设置文件读取Python项目路径
      const settings = readSettings()
      const savedPath = settings.pythonProjectPath as string | undefined

      if (!savedPath) {
        return {
          success: false,
          error: '请先在设置中配置 SharkVisionLiteServer 路径'
        }
      }

      startPythonServer(savedPath)
      // 等待服务器启动（服务器需要加载模型）
      await new Promise((resolve) => setTimeout(resolve, 5000))
      return { success: true, port: PYTHON_SERVER_PORT }
    }
    return { success: true, port: PYTHON_SERVER_PORT, message: '服务已在运行' }
  })

  ipcMain.handle('detection:stop-server', () => {
    stopPythonServer()
    return { success: true }
  })

  ipcMain.handle('detection:get-status', () => {
    return {
      running: pythonProcess !== null,
      port: PYTHON_SERVER_PORT
    }
  })
  // --- 结束 ---

  // --- 修改: 窗口控制 IPC 监听器以支持全屏切换 ---
  ipcMain.on('window-minimize', () => {
    mainWindow?.minimize()
  })

  ipcMain.on('window-maximize', () => {
    // 现在这个按钮用于切换全屏状态
    if (mainWindow) {
      mainWindow.setFullScreen(!mainWindow.isFullScreen())
    }
  })

  ipcMain.on('window-close', () => {
    mainWindow?.close()
  })

  // --- 新增: 比赛状态控制 ---
  ipcMain.on(
    'set-match-status',
    (_event, status: 'waiting' | 'technical_pause' | 'paused' | 'running') => {
      console.log('[Main] 收到比赛状态切换请求:', status)
      // 广播状态给所有窗口
      if (mainWindow) {
        mainWindow.webContents.send('match-status-changed', status)
      }
    }
  )
  // --- 结束 ---

  // Clean up Python service when window closes
  mainWindow.on('closed', () => {
    console.log('[Main] Main window closed, cleaning up Python service')
    stopPythonServer()
    mainWindow = null
  })

  // 当窗口进入/退出全屏时，通知渲染器进程更新UI
  mainWindow.on('enter-full-screen', () => {
    mainWindow?.webContents.send('window-maximized-state', true)
  })
  mainWindow.on('leave-full-screen', () => {
    mainWindow?.webContents.send('window-maximized-state', false)
  })
  // --- 结束 ---

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(() => {
  // --- 注册自定义协议以访问本地文件 ---
  protocol.registerFileProtocol('app', (request, callback) => {
    const url = request.url.slice('app://'.length)
    try {
      const filePath = join(__dirname, '../../resources', url)
      callback({ path: filePath })
    } catch (error) {
      console.error(`无法解析自定义协议路径: ${request.url}`, error)
      callback({ error: -6 })
    }
  })

  // --- 注册 local-file 协议用于访问任意本地文件 ---
  protocol.registerFileProtocol('local-file', (request, callback) => {
    // local-file://E:/download/video.mp4 -> E:/download/video.mp4
    let filePath = request.url.slice('local-file://'.length)
    // URL 解码并处理 Windows 路径
    filePath = decodeURIComponent(filePath)
    // 处理可能的 / 转 \
    filePath = filePath.replace(/\//g, '\\')
    console.log('[Protocol] local-file 请求:', request.url, '-> 文件路径:', filePath)
    callback({ path: filePath })
  })
  // --- 结束 ---

  // Set app user model id for windows
  electronApp.setAppUserModelId('com.robomaster.client')

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  createSplashWindow()

  // 在闪屏阶段预加载 3D 模型
  preloadMapModel()

  createWindow()

  // --- 初始化共享内存/Named Pipe 桥接 ---
  if (mainWindow) {
    initShmBridge(mainWindow)
    initPipeServerIpc(mainWindow) // 初始化 Pipe 服务器管理 IPC
    initUdpBridge(mainWindow) // 初始化 UDP 图传桥接
    initSignalingServer(mainWindow) // 初始化 WebRTC 信令服务器
    initMqttService(mainWindow) // 初始化 MQTT 服务
  }

  // --- 启动 Python 检测服务器（已改为手动启动） ---

  // --- Register global F11 shortcut (always registered, but controlled by state) ---
  globalShortcut.register('F11', () => {
    console.log('[Main] F11 pressed, current enabled state:', isF11Enabled)
    if (isF11Enabled && mainWindow && !mainWindow.isDestroyed()) {
      const isFullScreen = mainWindow.isFullScreen()
      mainWindow.setFullScreen(!isFullScreen)
      console.log('[Main] F11 toggle fullscreen:', !isFullScreen)
    } else {
      console.log('[Main] F11 disabled, ignoring')
    }
  })
  console.log('[Main] F11 global shortcut registered')

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  stopPythonServer() // 停止 Python 服务
  stopPipeServer() // 停止 Pipe 服务器
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// Ensure all resources are cleaned up before app exits
app.on('before-quit', () => {
  console.log('[Main] App preparing to quit, cleaning up resources...')
  stopPythonServer()
  stopPipeServer()
})

app.on('will-quit', () => {
  console.log('[Main] App about to quit, unregistering shortcuts...')
  stopPythonServer() // Ensure cleanup again
  stopPipeServer() // 停止 Pipe 服务器
  cleanupShmBridge() // 清理共享内存桥接
  cleanupUdpBridge() // 清理 UDP 图传桥接
  cleanupSignalingServer() // 清理 WebRTC 信令服务器
  cleanupMqttService() // 清理 MQTT 服务
  globalShortcut.unregisterAll()
})

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.

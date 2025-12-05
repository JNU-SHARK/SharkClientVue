import { app, shell, BrowserWindow, ipcMain, protocol } from 'electron'
import path, { join, dirname } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '/resources/SHARK.ico?asset'
import splash from '/resources/splash.html?asset'
import fs, {
  readFileSync,
  writeFileSync,
  existsSync,
  readdirSync,
  watch,
  unlinkSync,
  renameSync,
  mkdirSync,
  statSync
} from 'fs'
import yaml from 'js-yaml'
import { spawn, spawnSync, ChildProcess } from 'child_process'
import { initShmBridge, cleanupShmBridge, initPipeServerIpc, stopPipeServer } from './shm-bridge'
import { initUdpBridge, cleanupUdpBridge } from './udp-bridge'
import { initSignalingServer, cleanupSignalingServer } from './signaling-server'
import { initMqttService, cleanupMqttService, parseCustomData } from './mqtt-service'

// --- GPU 崩溃修复: 添加命令行参数 ---
// 在 app.ready 之前配置，防止 GPU 进程崩溃
app.commandLine.appendSwitch('disable-gpu-sandbox')
app.commandLine.appendSwitch('ignore-gpu-blocklist')

// --- Linux 性能优化和输入法支持 ---
if (process.platform === 'linux') {
  // 启用硬件加速和 GPU 光栅化
  app.commandLine.appendSwitch('enable-gpu-rasterization')
  app.commandLine.appendSwitch('enable-zero-copy')
  app.commandLine.appendSwitch('enable-native-gpu-memory-buffers')
  // 使用 GPU 进行视频解码
  app.commandLine.appendSwitch('enable-accelerated-video-decode')
  app.commandLine.appendSwitch('enable-accelerated-video-encode')
  // 启用 Vulkan (NVIDIA 支持) 和输入法支持
  app.commandLine.appendSwitch(
    'enable-features',
    'Vulkan,VaapiVideoDecoder,VaapiVideoEncoder,UseOzonePlatform'
  )
  app.commandLine.appendSwitch('ozone-platform', 'x11') // 使用 x11 而不是 wayland 以获得更好的兼容性
  // 禁用 VSync 限制以提高帧率（可选，可能导致撕裂）
  // app.commandLine.appendSwitch('disable-frame-rate-limit')
  // 使用 GPU 合成
  app.commandLine.appendSwitch('enable-gpu-compositing')
  // 减少渲染延迟
  app.commandLine.appendSwitch('disable-renderer-backgrounding')
}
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
// --- 机器人配置类型 (简化版 - 只用于自定义数据协议路径) ---
interface RobotTypeConfig {
  customDataProto?: string
}

interface RobotMapping {
  type: string
  team: string
  number: number
  id: number // 唯一ID，由用户预先与服务器协商确定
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
    const glbPath = join(__dirname, '../../resources/models/map/rmuc2026.glb')

    // GLB 是单文件格式，包含所有资源
    if (existsSync(glbPath)) {
      const glbBuffer = readFileSync(glbPath)
      modelCache.gltfData = glbBuffer.buffer.slice(
        glbBuffer.byteOffset,
        glbBuffer.byteOffset + glbBuffer.byteLength
      )
      console.log('[Main] GLB 文件预加载成功，大小:', glbBuffer.length, 'bytes')
      modelCache.loaded = true
      console.log('[Main] 3D 地图模型预加载完成')
    } else {
      console.warn('[Main] GLB 文件不存在:', glbPath)
    }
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

// --- HUD 模板路径 ---
const hudTemplatesPath = join(__dirname, '../../resources/HUDPanel')

// --- 新增: 清理空模板 ---
function cleanupEmptyTemplates(): void {
  try {
    if (!existsSync(hudTemplatesPath)) return
    const files = readdirSync(hudTemplatesPath).filter((file) => file.endsWith('.xml'))

    for (const file of files) {
      const filePath = join(hudTemplatesPath, file)
      const content = readFileSync(filePath, 'utf-8')

      // Check title
      const titleMatch = content.match(/<title>(.*?)<\/title>/)
      const title = titleMatch ? titleMatch[1] : ''

      // Check component
      const componentMatch = content.match(/<component>(.*?)<\/component>/)
      const component = componentMatch ? componentMatch[1] : ''

      // Criteria: Title starts with "新建窗口" AND component is empty
      if (title.startsWith('新建窗口') && (!component || component.trim() === '')) {
        console.log(`[Main] Cleaning up empty template: ${file}`)
        unlinkSync(filePath)
      }
    }
  } catch (error) {
    console.error('[Main] Failed to cleanup templates:', error)
  }
}

let splashWindow: BrowserWindow | null = null
let splashReady = false
let mainWindowReady = false

function createSplashWindow(): Promise<void> {
  return new Promise((resolve) => {
    splashWindow = new BrowserWindow({
      width: 450,
      height: 300,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      center: true,
      resizable: false,
      show: false, // 先隐藏，加载完成后再显示
      icon,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true
      }
    })

    splashWindow.once('ready-to-show', () => {
      splashWindow?.show()
      splashReady = true
      console.log('[Main] 闪屏窗口已显示')
      resolve()
    })

    splashWindow.loadFile(splash)

    splashWindow.on('closed', () => {
      splashWindow = null
    })
  })
}

// 关闭闪屏并显示主窗口的统一函数
function transitionToMainWindow(): void {
  if (!mainWindowReady || !splashReady) {
    return
  }

  // 确保至少显示闪屏2秒
  const minSplashTime = 2000
  const elapsed = Date.now() - splashStartTime
  const remaining = Math.max(0, minSplashTime - elapsed)

  setTimeout(() => {
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.close()
    }
    if (mainWindow && !mainWindow.isDestroyed()) {
      // 使用 simpleFullscreen 代替 setFullScreen（避免输入法问题）
      mainWindow.setSimpleFullScreen(true)
      mainWindow.show()
      mainWindow.focus()
      console.log('[Main] 主窗口已显示（使用 simpleFullscreen）')
    }
  }, remaining)
}

let splashStartTime = 0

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
    fullscreen: false, // 先不全屏，等窗口显示后再切换
    simpleFullscreen: false, // 使用 simpleFullscreen 以支持输入法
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
    },
    // 启用输入法支持（Linux 必需）
    ...(process.platform === 'linux' && { enableLargerThanScreen: true })
  })

  mainWindow.on('ready-to-show', () => {
    mainWindowReady = true
    console.log('[Main] 主窗口准备就绪')
    transitionToMainWindow()
  })

  // --- 窗口快捷键 ---
  mainWindow.webContents.on('before-input-event', (event, input) => {
    // 调试：打印所有按键（包括媒体键）
    console.log('[Main] Key event:', {
      key: input.key,
      code: input.code,
      type: input.type
    })

    // F2 或 AudioVolumeDown: 开发者工具
    if (input.type === 'keyDown' && (input.key === 'F2' || input.code === 'AudioVolumeDown')) {
      if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.webContents.isDevToolsOpened()) {
          mainWindow.webContents.closeDevTools()
        } else {
          mainWindow.webContents.openDevTools()
        }
        event.preventDefault()
      }
    }

    // F11 或可能的媒体键: 全屏切换（仅当启用时）
    if (input.type === 'keyDown' && (input.key === 'F11' || input.code === 'F11')) {
      if (isF11Enabled && mainWindow && !mainWindow.isDestroyed()) {
        const isFullScreen = mainWindow.isSimpleFullScreen()
        mainWindow.setSimpleFullScreen(!isFullScreen)
        console.log('[Main] F11 toggle simpleFullscreen:', !isFullScreen)
        event.preventDefault()
      }
    }
  })

  // --- DevTools 控制 ---
  ipcMain.handle('open-devtools', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.openDevTools()
    }
  })

  ipcMain.handle('close-devtools', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.closeDevTools()
    }
  })

  ipcMain.handle('is-devtools-opened', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      return mainWindow.webContents.isDevToolsOpened()
    }
    return false
  })

  // --- F11 Shortcut Control ---
  ipcMain.on('set-f11-shortcut', (_event, enabled: boolean) => {
    console.log('[Main] F11 shortcut request received:', enabled)
    isF11Enabled = enabled
    console.log('[Main] F11 state updated to:', isF11Enabled)
  })
  // --- End ---

  // --- 车辆物理配置 API ---
  ipcMain.handle('vehicle-physics:read', async (_event, vehicleId: string) => {
    try {
      const configPath = path.join(
        app.getPath('userData'),
        '..',
        'resources',
        'VehiclePhysics',
        `${vehicleId}.xml`
      )
      const content = fs.readFileSync(configPath, 'utf-8')
      return content
    } catch (error) {
      console.error('[Main] 读取车辆配置失败:', error)
      throw error
    }
  })

  ipcMain.handle('vehicle-physics:list', async () => {
    try {
      const configDir = path.join(app.getPath('userData'), '..', 'resources', 'VehiclePhysics')
      const files = fs.readdirSync(configDir).filter((f) => f.endsWith('.xml'))
      const configs: Array<{ id: string; name: string }> = []

      for (const file of files) {
        const id = path.basename(file, '.xml')
        const content = fs.readFileSync(path.join(configDir, file), 'utf-8')
        // 使用正则提取 name 属性
        const nameMatch = content.match(/<VehiclePhysics[^>]+name="([^"]+)"/)
        const name = nameMatch ? nameMatch[1] : id
        configs.push({ id, name })
      }

      return configs
    } catch (error) {
      console.error('[Main] 读取车辆配置列表失败:', error)
      return []
    }
  })
  // --- 结束 ---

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

  // --- 新增: 读取 YAML 配置文件 ---
  ipcMain.handle('read-yaml-config', (_event, filename: string) => {
    try {
      const configPath = join(__dirname, '../../resources', filename)
      if (!existsSync(configPath)) {
        console.warn(`[Main] YAML 配置文件不存在: ${configPath}`)
        return null
      }
      const content = readFileSync(configPath, 'utf-8')
      const yaml = require('js-yaml')
      return yaml.load(content)
    } catch (error) {
      console.error(`[Main] 读取 YAML 配置失败: ${filename}`, error)
      return null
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

  // --- 自定义数据块配置 IPC ---
  ipcMain.handle('get-custom-data-blocks', () => {
    const settings = readSettings()
    return settings.customDataBlocks || []
  })

  ipcMain.handle('save-custom-data-blocks', (_event, blocks: unknown[]) => {
    const settings = readSettings()
    settings.customDataBlocks = blocks
    writeSettings(settings)
    return { success: true }
  })

  // 同步生成 ReceiveDataBlock.proto
  ipcMain.handle('sync-send-data-proto', (_event, blocks: unknown[]) => {
    try {
      // 修改为项目本地路径
      const protoPath = join(__dirname, '../../resources/CustomData/ReceiveDataBlock.proto')
      const protoDir = dirname(protoPath)

      // 确保目录存在
      if (!existsSync(protoDir)) {
        mkdirSync(protoDir, { recursive: true })
      }

      // 智能拼合小数据类型到 int32 块中
      interface PackedBlock {
        type: 'packed' | 'single'
        name: string
        desc: string
        fields: Array<{
          name: string
          desc: string
          dataType: number
          bitOffset: number
          bitSize: number
          originalIndex: number
        }>
      }

      const packedBlocks: PackedBlock[] = []
      let currentPackedBlock: PackedBlock | null = null
      let currentBitOffset = 0

      // 数据类型大小映射（位）
      const typeSizes: Record<number, number> = {
        0: 1, // FLAG (bool) - 1 bit
        2: 8, // INT8 - 8 bits
        3: 16 // INT16 - 16 bits
      }

      ;(blocks as any[]).forEach((block: any, index: number) => {
        const dataType = block.dataType
        const bitSize = typeSizes[dataType]

        // 可以拼合的类型：FLAG(1bit), INT8(8bit), INT16(16bit)
        if (bitSize && currentBitOffset + bitSize <= 32) {
          // 创建新的拼合块或添加到现有拼合块
          if (!currentPackedBlock) {
            currentPackedBlock = {
              type: 'packed',
              name: `PackedBlock_${packedBlocks.length + 1}`,
              desc: '自动拼合的小数据块',
              fields: []
            }
          }

          currentPackedBlock.fields.push({
            name: block.dataName || `field_${index + 1}`,
            desc: block.dataDesc || '',
            dataType: dataType,
            bitOffset: currentBitOffset,
            bitSize: bitSize,
            originalIndex: index
          })

          currentBitOffset += bitSize

          // 如果达到 32 位或无法再添加，保存当前拼合块
          if (currentBitOffset >= 32) {
            packedBlocks.push(currentPackedBlock)
            currentPackedBlock = null
            currentBitOffset = 0
          }
        } else {
          // 保存之前的拼合块（如果有）
          if (currentPackedBlock) {
            packedBlocks.push(currentPackedBlock)
            currentPackedBlock = null
            currentBitOffset = 0
          }

          // 大数据类型单独一个块
          const sanitizedName = (block.dataName || `data_${index + 1}`).replace(
            /[^a-zA-Z0-9_]/g,
            '_'
          )
          packedBlocks.push({
            type: 'single',
            name: sanitizedName,
            desc: block.dataDesc || block.dataName || '',
            fields: [
              {
                name: block.dataName || `field_${index + 1}`,
                desc: block.dataDesc || '',
                dataType: dataType,
                bitOffset: 0,
                bitSize: 0,
                originalIndex: index
              }
            ]
          })
        }
      })

      // 保存最后的拼合块
      if (currentPackedBlock) {
        packedBlocks.push(currentPackedBlock)
      }

      // 生成 proto 文件内容
      let protoContent = `syntax = "proto3";
package receive_data;

// 自动生成的接收数据块定义（用于解析 CustomByteBlock）
// 此文件由客户端自动生成，请勿手动编辑
// 优化策略：FLAG/INT8/INT16 自动拼合到 int32 块中以节省空间

message CustomDataBlock {
`

      // 辅助函数：获取类型名称
      function getTypeName(dataType: number): string {
        const names: Record<number, string> = {
          0: 'FLAG',
          1: 'UINT',
          2: 'INT8',
          3: 'INT16',
          4: 'INT32',
          5: 'STRING',
          6: 'FLOAT',
          7: 'BYTES',
          8: 'VIDEO'
        }
        return names[dataType] || 'UNKNOWN'
      }

      // 为每个优化后的块生成字段
      packedBlocks.forEach((packedBlock, blockIndex) => {
        const fieldNumber = blockIndex + 1

        if (packedBlock.type === 'packed') {
          // 拼合块：生成带位字段说明的 int32 字段
          protoContent += `  // 拼合字段 ${fieldNumber}: ${packedBlock.desc}
`
          packedBlock.fields.forEach((field) => {
            protoContent += `  // - ${field.name} (${getTypeName(field.dataType)}): bit[${field.bitOffset}:${field.bitOffset + field.bitSize - 1}]${field.desc ? ' - ' + field.desc : ''}
`
          })
          protoContent += `  sint32 packed_field_${fieldNumber} = ${fieldNumber};

`
        } else {
          // 单独块：按原有类型生成字段
          const field = packedBlock.fields[0]
          protoContent += `  // ${field.name}${field.desc ? ' - ' + field.desc : ''}
`

          let typeStr = ''
          switch (field.dataType) {
            case 0:
              typeStr = 'bool'
              break
            case 1:
              typeStr = 'uint64'
              break
            case 2:
              typeStr = 'sint32'
              break
            case 3:
              typeStr = 'sint32'
              break
            case 4:
              typeStr = 'sint32'
              break
            case 5:
              typeStr = 'string'
              break
            case 6:
              typeStr = 'float'
              break
            case 7:
              typeStr = 'bytes'
              break
            case 8: // VIDEO
              typeStr = 'bytes'
              // 添加视频配置注释（如果存在）
              // 注意：block 是原始数据块，packedBlock.fields[0] 是优化后的字段信息
              // 我们需要从原始 blocks 数组中找到对应的 block
              const originalBlock = (blocks as any[])[field.originalIndex]
              if (originalBlock && originalBlock.videoConfig) {
                protoContent += `  // Video Config: ${originalBlock.videoConfig.encoding} ${originalBlock.videoConfig.width}x${originalBlock.videoConfig.height} @ ${originalBlock.videoConfig.fps}fps [${originalBlock.videoConfig.colorChannel || 'Color'}]
`
              }
              break
          }

          protoContent += `  ${typeStr} field_${fieldNumber} = ${fieldNumber};

`
        }
      })

      protoContent += `}
`

      // 写入文件
      writeFileSync(protoPath, protoContent, 'utf-8')

      // 生成优化报告
      const originalSize = (blocks as any[]).length
      const optimizedSize = packedBlocks.length
      const savedBlocks = originalSize - optimizedSize
      console.log(
        `[Main] ReceiveDataBlock.proto 已同步更新
  原始数据块: ${originalSize} 个
  优化后: ${optimizedSize} 个
  节省: ${savedBlocks} 个块 (${((savedBlocks / originalSize) * 100).toFixed(1)}%)
  路径: ${protoPath}`
      )

      return {
        success: true,
        path: protoPath,
        optimization: {
          original: originalSize,
          optimized: optimizedSize,
          saved: savedBlocks
        }
      }
    } catch (error) {
      console.error('[Main] 同步 proto 文件失败:', error)
      return { success: false, error: String(error) }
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

  // --- HUD 模板管理 IPC ---

  // 获取所有 HUD 模板
  ipcMain.handle('hud:get-templates', () => {
    try {
      if (!existsSync(hudTemplatesPath)) {
        return []
      }
      const files = readdirSync(hudTemplatesPath).filter((file) => file.endsWith('.xml'))
      return files.map((file) => {
        const content = readFileSync(join(hudTemplatesPath, file), 'utf-8')
        return { filename: file, content }
      })
    } catch (error) {
      console.error('[Main] 读取 HUD 模板失败:', error)
      return []
    }
  })

  // 监听 HUD 模板变化
  try {
    if (existsSync(hudTemplatesPath)) {
      watch(hudTemplatesPath, (eventType, filename) => {
        if (filename && filename.endsWith('.xml')) {
          console.log(`[Main] HUD 模板变化: ${eventType} ${filename}`)
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('hud:template-changed', { eventType, filename })
          }
        }
      })
      console.log('[Main] HUD 模板监听已启动')
    }
  } catch (error) {
    console.error('[Main] 启动 HUD 模板监听失败:', error)
  }

  // 保存 HUD 模板
  ipcMain.handle('hud:save-template', (_event, filename: string, content: string) => {
    try {
      if (!filename.endsWith('.xml')) filename += '.xml'
      const filePath = join(hudTemplatesPath, filename)
      writeFileSync(filePath, content, 'utf-8')
      return { success: true }
    } catch (error) {
      console.error('[Main] 保存 HUD 模板失败:', error)
      return { success: false, error: String(error) }
    }
  })

  // 更新 HUD 模板标题
  ipcMain.handle('hud:update-template-title', (_event, id: string, newTitle: string) => {
    try {
      if (!existsSync(hudTemplatesPath)) return { success: false, error: 'Directory not found' }

      const files = readdirSync(hudTemplatesPath).filter((file) => file.endsWith('.xml'))
      for (const file of files) {
        const filePath = join(hudTemplatesPath, file)
        let content = readFileSync(filePath, 'utf-8')

        // 简单的正则匹配 ID
        // <HUDPanel id="custom-panel-template">
        const idMatch = content.match(/<HUDPanel\s+id=["']([^"']+)["']/)
        if (idMatch && idMatch[1] === id) {
          // 1. 更新内容
          const newContent = content.replace(/<title>.*?<\/title>/, `<title>${newTitle}</title>`)
          writeFileSync(filePath, newContent, 'utf-8')

          // 2. 重命名文件
          // 简单的文件名清理，保留中文、字母、数字、下划线、连字符
          const safeTitle = newTitle.replace(/[\\/:*?"<>|]/g, '_')
          const newFilename = `${safeTitle}.xml`
          const newFilePath = join(hudTemplatesPath, newFilename)

          if (filePath !== newFilePath) {
            try {
              // 如果目标文件已存在，添加时间戳避免覆盖
              if (existsSync(newFilePath)) {
                const timestamp = Date.now()
                const uniqueFilename = `${safeTitle}_${timestamp}.xml`
                renameSync(filePath, join(hudTemplatesPath, uniqueFilename))
              } else {
                renameSync(filePath, newFilePath)
              }
            } catch (renameError) {
              console.error('[Main] 重命名文件失败:', renameError)
              // 重命名失败不视为整个操作失败，因为内容已更新
            }
          }

          return { success: true }
        }
      }
      return { success: false, error: 'Template not found' }
    } catch (error) {
      console.error('[Main] 更新 HUD 模板标题失败:', error)
      return { success: false, error: String(error) }
    }
  })

  // 删除 HUD 模板
  ipcMain.handle('hud:delete-template', (_event, id: string) => {
    try {
      if (!existsSync(hudTemplatesPath)) return { success: false, error: 'Directory not found' }

      const files = readdirSync(hudTemplatesPath).filter((file) => file.endsWith('.xml'))
      for (const file of files) {
        const filePath = join(hudTemplatesPath, file)
        const content = readFileSync(filePath, 'utf-8')

        const idMatch = content.match(/<HUDPanel\s+id=["']([^"']+)["']/)
        if (idMatch && idMatch[1] === id) {
          unlinkSync(filePath)
          console.log(`[Main] Deleted template: ${file}`)
          return { success: true }
        }
      }
      return { success: false, error: 'Template not found' }
    } catch (error) {
      console.error('[Main] 删除 HUD 模板失败:', error)
      return { success: false, error: String(error) }
    }
  })

  // --- Dashboard 界面配置管理 IPC ---
  const dashboardConfigPath = join(__dirname, '../../resources/DashboardConfig')

  // 确保目录存在
  if (!existsSync(dashboardConfigPath)) {
    mkdirSync(dashboardConfigPath, { recursive: true })
  }

  // 获取所有界面配置列表
  ipcMain.handle('dashboard-config:list', () => {
    try {
      if (!existsSync(dashboardConfigPath)) {
        return { success: true, configs: [] }
      }
      const files = readdirSync(dashboardConfigPath).filter((file) => file.endsWith('.xml'))
      const configs = files.map((file) => {
        const filePath = join(dashboardConfigPath, file)
        const content = readFileSync(filePath, 'utf-8')
        // 解析配置名称
        const nameMatch = content.match(/<name>(.*?)<\/name>/)
        const name = nameMatch ? nameMatch[1] : file.replace('.xml', '')
        // 获取文件修改时间
        const stats = statSync(filePath)
        return {
          filename: file,
          name,
          modifiedAt: stats.mtime.toISOString()
        }
      })
      return { success: true, configs }
    } catch (error) {
      console.error('[Main] 读取界面配置列表失败:', error)
      return { success: false, configs: [], error: String(error) }
    }
  })

  // 加载指定界面配置
  ipcMain.handle('dashboard-config:load', (_event, filename: string) => {
    try {
      if (!filename.endsWith('.xml')) filename += '.xml'
      const filePath = join(dashboardConfigPath, filename)
      if (!existsSync(filePath)) {
        return { success: false, error: 'Config file not found' }
      }
      const content = readFileSync(filePath, 'utf-8')
      return { success: true, content }
    } catch (error) {
      console.error('[Main] 加载界面配置失败:', error)
      return { success: false, error: String(error) }
    }
  })

  // 保存界面配置
  ipcMain.handle('dashboard-config:save', (_event, filename: string, content: string) => {
    try {
      if (!filename.endsWith('.xml')) filename += '.xml'
      const filePath = join(dashboardConfigPath, filename)
      writeFileSync(filePath, content, 'utf-8')
      console.log(`[Main] 保存界面配置: ${filename}`)
      return { success: true }
    } catch (error) {
      console.error('[Main] 保存界面配置失败:', error)
      return { success: false, error: String(error) }
    }
  })

  // 删除界面配置
  ipcMain.handle('dashboard-config:delete', (_event, filename: string) => {
    try {
      if (!filename.endsWith('.xml')) filename += '.xml'
      const filePath = join(dashboardConfigPath, filename)
      if (!existsSync(filePath)) {
        return { success: false, error: 'Config file not found' }
      }
      unlinkSync(filePath)
      console.log(`[Main] 删除界面配置: ${filename}`)
      return { success: true }
    } catch (error) {
      console.error('[Main] 删除界面配置失败:', error)
      return { success: false, error: String(error) }
    }
  })

  // 检查窗口是否被其他配置使用
  ipcMain.handle('dashboard-config:check-panel-usage', (_event, panelId: string) => {
    try {
      if (!existsSync(dashboardConfigPath)) {
        return { success: true, usedBy: [] }
      }
      const files = readdirSync(dashboardConfigPath).filter((file) => file.endsWith('.xml'))
      const usedBy: Array<{ filename: string; name: string }> = []

      for (const file of files) {
        const filePath = join(dashboardConfigPath, file)
        const content = readFileSync(filePath, 'utf-8')
        // 检查配置中是否包含该面板ID
        if (content.includes(`id="${panelId}"`) || content.includes(`panelId="${panelId}"`)) {
          const nameMatch = content.match(/<name>(.*?)<\/name>/)
          const name = nameMatch ? nameMatch[1] : file.replace('.xml', '')
          usedBy.push({ filename: file, name })
        }
      }

      return { success: true, usedBy }
    } catch (error) {
      console.error('[Main] 检查面板使用情况失败:', error)
      return { success: false, usedBy: [], error: String(error) }
    }
  })
  // --- Dashboard 界面配置管理 IPC 结束 ---

  // --- 固定图形管理 IPC ---
  const graphicBasePath = join(__dirname, '../../resources/CustomElement')
  const graphicFixPath = join(graphicBasePath, 'Fix')
  const graphicBasicPath = join(graphicBasePath, 'Basic')
  const graphicDynamicPath = join(graphicBasePath, 'Dynamic')

  // 确保所有文件夹存在
  ;[graphicFixPath, graphicBasicPath, graphicDynamicPath].forEach((path) => {
    if (!existsSync(path)) {
      mkdirSync(path, { recursive: true })
    }
  })

  // 获取所有类别的图形模板
  ipcMain.handle('graphic:get-all-categories', () => {
    try {
      const categories = {
        basic: [] as Array<{ filename: string; content: string }>,
        dynamic: [] as Array<{ filename: string; content: string }>,
        fix: [] as Array<{ filename: string; content: string }>
      }

      const readCategory = (path: string) => {
        if (!existsSync(path)) return []
        const files = readdirSync(path).filter((file) => file.endsWith('.xml'))
        return files.map((file) => {
          const content = readFileSync(join(path, file), 'utf-8')
          return { filename: file.replace('.xml', ''), content }
        })
      }

      categories.basic = readCategory(graphicBasicPath)
      categories.dynamic = readCategory(graphicDynamicPath)
      categories.fix = readCategory(graphicFixPath)

      return categories
    } catch (error) {
      console.error('[Main] 读取图形模板分类失败:', error)
      return { basic: [], dynamic: [], fix: [] }
    }
  })

  ipcMain.handle('graphic:get-list', () => {
    try {
      if (!existsSync(graphicFixPath)) return []
      const files = readdirSync(graphicFixPath).filter((file) => file.endsWith('.xml'))
      return files.map((file) => {
        const content = readFileSync(join(graphicFixPath, file), 'utf-8')
        return { filename: file, content }
      })
    } catch (error) {
      console.error('[Main] 读取固定图形列表失败:', error)
      return []
    }
  })

  ipcMain.handle('graphic:save', (_event, filename: string, content: string) => {
    try {
      if (!filename.endsWith('.xml')) filename += '.xml'
      const filePath = join(graphicFixPath, filename)
      writeFileSync(filePath, content, 'utf-8')
      return { success: true }
    } catch (error) {
      console.error('[Main] 保存固定图形失败:', error)
      return { success: false, error: String(error) }
    }
  })

  ipcMain.handle('graphic:delete', (_event, filename: string) => {
    try {
      if (!filename.endsWith('.xml')) filename += '.xml'
      const filePath = join(graphicFixPath, filename)
      if (existsSync(filePath)) {
        unlinkSync(filePath)
        return { success: true }
      }
      return { success: false, error: 'File not found' }
    } catch (error) {
      console.error('[Main] 删除固定图形失败:', error)
      return { success: false, error: String(error) }
    }
  })

  ipcMain.handle('graphic:rename', (_event, oldName: string, newName: string) => {
    try {
      if (!oldName.endsWith('.xml')) oldName += '.xml'
      if (!newName.endsWith('.xml')) newName += '.xml'
      const oldPath = join(graphicFixPath, oldName)
      const newPath = join(graphicFixPath, newName)

      if (existsSync(oldPath)) {
        renameSync(oldPath, newPath)
        return { success: true }
      }
      return { success: false, error: 'File not found' }
    } catch (error) {
      console.error('[Main] 重命名固定图形失败:', error)
      return { success: false, error: String(error) }
    }
  })
  // --- 结束 ---

  // --- 新增: 地形数据保存 IPC ---
  const physicsPath = join(__dirname, '../../resources/physics')
  if (!existsSync(physicsPath)) {
    mkdirSync(physicsPath, { recursive: true })
  }

  ipcMain.handle('save-terrain-data', (_event, data: unknown) => {
    try {
      const filePath = join(physicsPath, 'terrain_data.json')
      writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8')
      console.log('[Main] 地形数据已保存:', filePath)
      return { success: true }
    } catch (error) {
      console.error('[Main] 保存地形数据失败:', error)
      return { success: false, error: String(error) }
    }
  })

  // --- 地图配置（围墙+地形）管理 API ---
  const mapConfigPath = join(__dirname, '../../resources/MapConfig')
  if (!existsSync(mapConfigPath)) {
    mkdirSync(mapConfigPath, { recursive: true })
  }

  // 获取所有地图配置列表
  ipcMain.handle('map-config-list', () => {
    try {
      const files = readdirSync(mapConfigPath).filter((f) => f.endsWith('.xml'))
      const configs: Array<{ name: string; filename: string; createdAt?: string }> = []

      for (const file of files) {
        const content = readFileSync(join(mapConfigPath, file), 'utf-8')
        // 简单解析 XML 获取名称
        const nameMatch = content.match(/<name>([^<]+)<\/name>/)
        const createdMatch = content.match(/<createdAt>([^<]+)<\/createdAt>/)
        configs.push({
          name: nameMatch ? nameMatch[1] : file.replace('.xml', ''),
          filename: file,
          createdAt: createdMatch ? createdMatch[1] : undefined
        })
      }

      return { success: true, configs }
    } catch (error) {
      console.error('[Main] 获取地图配置列表失败:', error)
      return { success: false, configs: [], error: String(error) }
    }
  })

  // 加载指定地图配置
  ipcMain.handle('map-config-load', (_event, filename: string) => {
    try {
      const filePath = join(mapConfigPath, filename)
      if (!existsSync(filePath)) {
        return { success: false, error: '配置文件不存在' }
      }

      const content = readFileSync(filePath, 'utf-8')

      // 解析 XML
      const parseXmlValue = (xml: string, tag: string): string | null => {
        const match = xml.match(new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`))
        return match ? match[1].trim() : null
      }

      const parseCorners = (xml: string): Array<{ x: number; z: number }> => {
        const corners: Array<{ x: number; z: number }> = []
        const cornerMatches = xml.matchAll(/<corner x="([^"]+)" z="([^"]+)"[^/]*\/>/g)
        for (const match of cornerMatches) {
          corners.push({ x: parseFloat(match[1]), z: parseFloat(match[2]) })
        }
        return corners
      }

      const name = parseXmlValue(content, 'name') || filename.replace('.xml', '')
      const wallHeight = parseFloat(parseXmlValue(content, 'wallHeight') || '2.0')
      const wallColor = parseXmlValue(content, 'wallColor') || '#3b82f6'
      const wallOpacity = parseFloat(parseXmlValue(content, 'wallOpacity') || '0.5')
      const corners = parseCorners(content)

      // 解析地形数据（如果存在）
      let terrainData = null
      const terrainSection = parseXmlValue(content, 'terrain')
      if (terrainSection) {
        // 支持 CDATA 格式: <data><![CDATA[...]]></data>
        const cdataMatch = terrainSection.match(/<data><!\[CDATA\[([\s\S]*?)\]\]><\/data>/)
        // 支持普通格式: <data>...</data>
        const normalMatch = terrainSection.match(/<data>([\s\S]*?)<\/data>/)
        const terrainJson = cdataMatch ? cdataMatch[1] : normalMatch ? normalMatch[1].trim() : null
        if (terrainJson) {
          try {
            terrainData = JSON.parse(terrainJson)
            console.log('[Main] 地形数据解析成功')
          } catch (e) {
            console.warn('[Main] 解析地形数据失败:', e)
          }
        }
      }

      // 解析模型变换（如果存在）
      let modelTransform: {
        positionX: number
        positionY: number
        positionZ: number
        rotationX: number
        rotationY: number
        rotationZ: number
      } | null = null
      const modelTransformSection = parseXmlValue(content, 'modelTransform')
      if (modelTransformSection) {
        modelTransform = {
          positionX: parseFloat(parseXmlValue(modelTransformSection, 'positionX') || '0'),
          positionY: parseFloat(parseXmlValue(modelTransformSection, 'positionY') || '0'),
          positionZ: parseFloat(parseXmlValue(modelTransformSection, 'positionZ') || '0'),
          rotationX: parseFloat(parseXmlValue(modelTransformSection, 'rotationX') || '0'),
          rotationY: parseFloat(parseXmlValue(modelTransformSection, 'rotationY') || '0'),
          rotationZ: parseFloat(parseXmlValue(modelTransformSection, 'rotationZ') || '0')
        }
      }

      console.log('[Main] 地图配置已加载:', filename)
      return {
        success: true,
        config: {
          name,
          boundary: { corners, wallHeight, wallColor, wallOpacity },
          terrain: terrainData,
          modelTransform
        }
      }
    } catch (error) {
      console.error('[Main] 加载地图配置失败:', error)
      return { success: false, error: String(error) }
    }
  })

  // 保存地图配置
  ipcMain.handle(
    'map-config-save',
    (
      _event,
      data: {
        name: string
        boundary: {
          corners: Array<{ x: number; z: number }>
          wallHeight: number
          wallColor: string
          wallOpacity: number
        }
        terrain?: {
          data: number[][]
          minX: number
          minZ: number
          stepX: number
          stepZ: number
          density: number
        } | null
      }
    ) => {
      try {
        // 生成安全的文件名
        const safeFilename =
          data.name.replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]/g, '_').substring(0, 50) + '.xml'
        const filePath = join(mapConfigPath, safeFilename)

        // 构建 XML
        const cornersXml = data.boundary.corners
          .map((c) => `      <corner x="${c.x.toFixed(3)}" z="${c.z.toFixed(3)}" />`)
          .join('\n')

        let terrainXml = ''
        if (data.terrain) {
          terrainXml = `
  <terrain>
    <data><![CDATA[${JSON.stringify(data.terrain)}]]></data>
  </terrain>`
        }

        let modelTransformXml = ''
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        if ((data as any).modelTransform) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const mt = (data as any).modelTransform
          modelTransformXml = `
  <modelTransform>
    <positionX>${mt.positionX}</positionX>
    <positionY>${mt.positionY}</positionY>
    <positionZ>${mt.positionZ}</positionZ>
    <rotationX>${mt.rotationX}</rotationX>
    <rotationY>${mt.rotationY}</rotationY>
    <rotationZ>${mt.rotationZ}</rotationZ>
  </modelTransform>`
        }

        const xml = `<?xml version="1.0" encoding="UTF-8"?>
<MapConfig>
  <name>${data.name}</name>
  <createdAt>${new Date().toISOString()}</createdAt>
  
  <boundary>
    <wallHeight>${data.boundary.wallHeight}</wallHeight>
    <wallColor>${data.boundary.wallColor}</wallColor>
    <wallOpacity>${data.boundary.wallOpacity}</wallOpacity>
    <corners>
${cornersXml}
    </corners>
  </boundary>${terrainXml}${modelTransformXml}
</MapConfig>`

        writeFileSync(filePath, xml, 'utf-8')
        console.log('[Main] 地图配置已保存:', filePath)
        return { success: true, filename: safeFilename }
      } catch (error) {
        console.error('[Main] 保存地图配置失败:', error)
        return { success: false, error: String(error) }
      }
    }
  )

  // 删除地图配置
  ipcMain.handle('map-config-delete', (_event, filename: string) => {
    try {
      const filePath = join(mapConfigPath, filename)
      if (existsSync(filePath)) {
        unlinkSync(filePath)
        console.log('[Main] 地图配置已删除:', filename)
        return { success: true }
      }
      return { success: false, error: '文件不存在' }
    } catch (error) {
      console.error('[Main] 删除地图配置失败:', error)
      return { success: false, error: String(error) }
    }
  })

  // 加载地形数据（从 JSON 文件）
  ipcMain.handle('terrain-data-load', () => {
    try {
      const terrainFile = join(physicsPath, 'terrain_data.json')
      if (existsSync(terrainFile)) {
        const data = JSON.parse(readFileSync(terrainFile, 'utf-8'))
        console.log('[Main] 地形数据已加载')
        return { success: true, data }
      }
      return { success: false, error: '地形数据文件不存在' }
    } catch (error) {
      console.error('[Main] 加载地形数据失败:', error)
      return { success: false, error: String(error) }
    }
  })
  // --- 结束 ---
  // --- 结束 ---

  // --- 修改: 窗口控制 IPC 监听器以支持全屏切换 ---
  ipcMain.on('window-minimize', () => {
    mainWindow?.minimize()
  })

  ipcMain.on('window-maximize', () => {
    // 现在这个按钮用于切换全屏状态（使用 simpleFullscreen）
    if (mainWindow) {
      mainWindow.setSimpleFullScreen(!mainWindow.isSimpleFullScreen())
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
  // simpleFullscreen 事件
  mainWindow.on('enter-html-full-screen', () => {
    mainWindow?.webContents.send('window-maximized-state', true)
  })
  mainWindow.on('leave-html-full-screen', () => {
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
    // 自动打开开发者工具（在单独窗口中）
    mainWindow.webContents.openDevTools({ mode: 'detach' })
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(async () => {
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

  // 记录闪屏开始时间
  splashStartTime = Date.now()

  // 先创建并显示闪屏
  await createSplashWindow()

  // 在闪屏阶段预加载 3D 模型
  preloadMapModel()

  // 创建主窗口（但不立即显示）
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

  // 解析自定义数据块
  ipcMain.handle('parse-custom-data', async (_event, protoPath: string, buffer: Uint8Array) => {
    return await parseCustomData(protoPath, buffer)
  })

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
  cleanupEmptyTemplates() // 清理空模板
  stopPythonServer() // Ensure cleanup again
  stopPipeServer() // 停止 Pipe 服务器
  cleanupShmBridge() // 清理共享内存桥接
  cleanupUdpBridge() // 清理 UDP 图传桥接
  cleanupSignalingServer() // 清理 WebRTC 信令服务器
  cleanupMqttService() // 清理 MQTT 服务
})

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.

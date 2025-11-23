import { app, shell, BrowserWindow, ipcMain, globalShortcut, protocol } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '/resources/SHARK.ico?asset'
import splash from '/resources/splash.html?asset'
import { readFileSync, writeFileSync, existsSync } from 'fs'
import yaml from 'js-yaml'
import { spawn, spawnSync, ChildProcess } from 'child_process'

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
  return new Promise((resolve, reject) => {
    if (!pythonProjectPath || typeof pythonProjectPath !== 'string') {
      console.error('[Main] Python 项目路径无效')
      resolve(false)
      return
    }
    console.log('[Main] 启动 Python 检测服务器 (FastAPI)...')
    console.log('[Main] Python 项目路径:', pythonProjectPath)
    console.log('[Main] 工作目录存在:', existsSync(pythonProjectPath))

    try {
      // 使用真实的检测服务器（main.py），而非测试服务器
      const serverPath = join(pythonProjectPath, 'server', 'main.py')
      console.log('[Main] 服务器文件:', serverPath)
      console.log('[Main] 服务器文件存在:', existsSync(serverPath))

      if (!existsSync(serverPath)) {
        console.error('[Main] 服务器文件不存在:', serverPath)
        console.error('[Main] 请确认路径是否指向 SharkVisionLiteServer 项目根目录')
        resolve(false)
        return
      }

      // 使用虚拟环境中的 Python 启动 FastAPI 服务器
      // Windows: .venv\Scripts\python.exe, Linux/Mac: .venv/bin/python
      const pythonExecutable = process.platform === 'win32' 
        ? join(pythonProjectPath, '.venv', 'Scripts', 'python.exe')
        : join(pythonProjectPath, '.venv', 'bin', 'python')
      
      pythonProcess = spawn(pythonExecutable, ['server/main.py'], {
        cwd: pythonProjectPath,
        stdio: ['ignore', 'pipe', 'pipe'],
        shell: false,  // 直接调用 Python 可执行文件，不需要 shell
        windowsHide: true,
        env: { ...process.env, PYTHONUNBUFFERED: '1' }
      })

      let serverReady = false
      let startupTimeout: NodeJS.Timeout

      // 设置启动超时（30秒）
      startupTimeout = setTimeout(() => {
        if (!serverReady) {
          console.error('[Main] Python 服务器启动超时')
          stopPythonServer()
          resolve(false)
        }
      }, 30000)

      pythonProcess.stdout?.on('data', (data) => {
        const msg = data.toString().trim()
        console.log('[Python Server]', msg)
        
        // 检测服务器就绪消息
        if (msg.includes('Uvicorn running on http://127.0.0.1:8000') || 
            msg.includes('Application startup complete') ||
            msg.includes('INFO:     Application startup complete')) {
          console.log('[Main] Python 服务器已完全启动并开始监听')
          serverReady = true
          clearTimeout(startupTimeout)
          resolve(true)
        }
      })
      
      pythonProcess.stderr?.on('data', (data) => {
        const msg = data.toString().trim()
        console.error('[Python Server Error]', msg)
        
        // 也检查stderr中的启动消息（某些情况下uvicorn可能输出到stderr）
        if (msg.includes('Uvicorn running on http://127.0.0.1:8000') || 
            msg.includes('Application startup complete')) {
          console.log('[Main] Python 服务器已完全启动并开始监听 (stderr)')
          serverReady = true
          clearTimeout(startupTimeout)
          resolve(true)
        }
      })
      
      pythonProcess.on('error', (error) => {
        console.error('[Main] Python 进程启动失败:', error.message)
        clearTimeout(startupTimeout)
        resolve(false)
      })
      
      pythonProcess.on('close', (code) => {
        console.log(`[Main] Python 服务器进程退出，代码: ${code}`)
        pythonProcess = null
        if (!serverReady) {
          clearTimeout(startupTimeout)
          resolve(false)
        }
      })
      
      if (pythonProcess.pid) {
        console.log('[Main] Python 服务器启动成功，PID:', pythonProcess.pid)
      } else {
        console.log('[Main] Python 服务器已启动（PID 未知）')
      }
      
      // 保存路径到设置文件
      const settings = readSettings()
      settings.pythonProjectPath = pythonProjectPath
      writeSettings(settings)
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error)
      console.error('[Main] 启动 Python 服务器失败:', errorMessage)
      resolve(false)
    }
  })
}
// --- 新增: 通过 IPC 启动服务器 ---
ipcMain.handle('start-python-server', async (_event, pythonProjectPath: string) => {
  stopPythonServer()
  
  // 启动服务器并等待其完全就绪
  const success = await startPythonServer(pythonProjectPath)
  
  if (success) {
    // 广播服务器状态给所有窗口（仅在窗口未销毁时）
    if (mainWindow && !mainWindow.isDestroyed()) {
      try {
        mainWindow.webContents.send('python-server-status', 'running')
      } catch {
        console.warn('[Main] 无法发送服务器状态（窗口可能已销毁）')
      }
    }
  }

  return { success }
})

function stopPythonServer(): void {
  if (pythonProcess) {
    console.log('[Main] 停止 Python 检测服务器...')
    const pid = pythonProcess.pid

    // 广播服务器停止状态（仅在窗口未销毁时）
    if (mainWindow && !mainWindow.isDestroyed()) {
      try {
        mainWindow.webContents.send('python-server-status', 'stopped')
      } catch {
        console.warn('[Main] 无法发送服务器状态（窗口可能已销毁）')
      }
    }

    // Windows 上使用 taskkill 强制终止进程树
    if (process.platform === 'win32' && pid) {
      try {
        // 使用 spawnSync 同步执行，确保进程被终止后再继续
        const result = spawnSync('taskkill', ['/pid', pid.toString(), '/T', '/F'], {
          shell: true,
          windowsHide: true
        })

        if (result.error) {
          console.error('[Main] taskkill 执行失败:', result.error)
          pythonProcess.kill('SIGKILL')
        } else {
          console.log('[Main] taskkill 执行成功, PID:', pid)
        }
      } catch (error) {
        console.error('[Main] taskkill 异常:', error)
        try {
          pythonProcess.kill('SIGKILL')
        } catch (killError) {
          console.error('[Main] kill 失败:', killError)
        }
      }
    } else {
      // 非 Windows 平台使用标准 kill
      try {
        pythonProcess.kill('SIGTERM')
        // 等待一下，如果还没终止则强制杀死
        setTimeout(() => {
          if (pythonProcess && !pythonProcess.killed) {
            pythonProcess.kill('SIGKILL')
          }
        }, 1000)
      } catch (error) {
        console.error('[Main] kill 失败:', error)
      }
    }

    pythonProcess = null
  }

  // 额外清理：尝试杀死占用 8000 端口的 Python 进程
  if (process.platform === 'win32') {
    try {
      // 查找占用 8000 端口的进程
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
              console.log('[Main] 发现端口 8000 被进程占用, PID:', portPid)
              spawnSync('taskkill', ['/pid', portPid, '/F'], {
                shell: true,
                windowsHide: true
              })
              console.log('[Main] 已清理端口 8000 的进程')
            }
          }
        }
      }
    } catch (error) {
      console.error('[Main] 端口清理失败:', error)
    }
  }
}
// --- 结束 ---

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
      autoplayPolicy: 'no-user-gesture-required' // 新增: 禁用自动播放策略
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

  // --- F11 快捷键控制 ---
  ipcMain.on('set-f11-shortcut', (_event, enabled: boolean) => {
    console.log('[Main] 收到 F11 快捷键设置请求:', enabled)
    isF11Enabled = enabled
    console.log('[Main] F11 状态已更新为:', isF11Enabled)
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
  ipcMain.on('set-match-status', (_event, status: 'waiting' | 'technical_pause' | 'paused' | 'running') => {
    console.log('[Main] 收到比赛状态切换请求:', status)
    // 广播状态给所有窗口
    if (mainWindow) {
      mainWindow.webContents.send('match-status-changed', status)
    }
  })
  // --- 结束 ---

  // 窗口关闭时清理 Python 服务
  mainWindow.on('closed', () => {
    console.log('[Main] 主窗口关闭，清理 Python 服务')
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
  createWindow()

  // --- 启动 Python 检测服务器（已改为手动启动） ---

  // --- 注册全局 F11 快捷键（始终注册，但根据状态控制是否执行）---
  globalShortcut.register('F11', () => {
    console.log('[Main] F11 按下，当前启用状态:', isF11Enabled)
    if (isF11Enabled && mainWindow && !mainWindow.isDestroyed()) {
      const isFullScreen = mainWindow.isFullScreen()
      mainWindow.setFullScreen(!isFullScreen)
      console.log('[Main] F11 切换全屏:', !isFullScreen)
    } else {
      console.log('[Main] F11 被禁用，忽略操作')
    }
  })
  console.log('[Main] F11 全局快捷键已注册')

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
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// 确保应用退出前清理所有资源
app.on('before-quit', () => {
  console.log('[Main] 应用准备退出，清理资源...')
  stopPythonServer()
})

app.on('will-quit', () => {
  console.log('[Main] 应用即将退出，注销快捷键...')
  stopPythonServer() // 再次确保清理
  globalShortcut.unregisterAll()
})

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.

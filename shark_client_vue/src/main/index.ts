import { app, shell, BrowserWindow, ipcMain, globalShortcut, protocol } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '/resources/SHARK.ico?asset'
import splash from '/resources/splash.html?asset'
import { readFileSync, writeFileSync, existsSync } from 'fs'
import yaml from 'js-yaml'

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
    icon // 新增: 为闪屏窗口设置图标
  })
  splashWindow.loadFile(splash)
  splashWindow.on('closed', () => {
    splashWindow = null
  })
}

function createWindow(): void {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 900,
    height: 670,
    show: false,
    frame: false, // 移除原生窗口框架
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
    if (splashWindow) {
      splashWindow.close()
    }
    mainWindow.show()
  })

  // --- F11 快捷键注册 ---
  ipcMain.on('set-f11-shortcut', (_event, enabled: boolean) => {
    if (enabled) {
      globalShortcut.register('F11', () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.setFullScreen(!mainWindow.isFullScreen())
        }
      })
    } else {
      globalShortcut.unregister('F11')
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

  // --- 新增: 监听来自 Worker 的消息 ---
  ipcMain.on('log-worker-message', (_event, message: string) => {
    console.log('[From Worker via Renderer]:', message)
  })
  // --- 结束 ---

  // --- 修改: 窗口控制 IPC 监听器以支持全屏切换 ---
  ipcMain.on('window-minimize', () => {
    mainWindow.minimize()
  })

  ipcMain.on('window-maximize', () => {
    // 现在这个按钮用于切换全屏状态
    mainWindow.setFullScreen(!mainWindow.isFullScreen())
  })

  ipcMain.on('window-close', () => {
    mainWindow.close()
  })

  // --- 新增: 响应重载请求 ---
  ipcMain.on('reload-window', () => {
    if (mainWindow) {
      mainWindow.webContents.reload()
    }
  })
  // --- 结束 ---

  // 当窗口进入/退出全屏时，通知渲染器进程更新UI
  mainWindow.on('enter-full-screen', () => {
    mainWindow.webContents.send('window-maximized-state', true)
  })
  mainWindow.on('leave-full-screen', () => {
    mainWindow.webContents.send('window-maximized-state', false)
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
  // --- 新增: 注册自定义协议以可靠地加载本地媒体文件 ---
  protocol.registerFileProtocol('app', (request, callback) => {
    // 从 URL 中剥离协议头，例如 'app://test.mp4' -> 'test.mp4'
    const url = request.url.slice('app://'.length)
    try {
      // 将路径正确地拼接为指向 resources 文件夹的物理路径
      const filePath = join(__dirname, '../../resources', url)
      callback({ path: filePath })
    } catch (error) {
      console.error(`无法解析自定义协议路径: ${request.url}`, error)
      callback({ error: -6 }) // FILE_NOT_FOUND
    }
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
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// 新增: 确保应用退出时注销所有快捷键
app.on('will-quit', () => {
  globalShortcut.unregisterAll()
})

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.

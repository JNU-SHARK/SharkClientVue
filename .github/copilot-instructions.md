# SharkClient 开发指南（AI 代理专用）

## 🏗️ 架构总览

Electron + Vue 3 + TypeScript 的 RoboMaster 比赛客户端，集成 WebRTC 实时图传和 Python AI 检测服务。三层架构：

- **主进程** (`src/main/index.ts`): 窗口管理、Python 子进程、文件 I/O、IPC 处理
- **预加载层** (`src/preload/index.ts`): 安全桥接，通过 `contextBridge` 暴露 `window.api`
- **渲染器** (`src/renderer/src/`): Vue 3 UI，视图在 `views/`，组件在 `components/`

## ⚡ 关键数据流

### WebRTC 视频管道

`Dashboard.vue` 使用 `simple-peer` 创建**本地双 peer 回环**（`ICE_CONFIG: { iceServers: [] }`），实现摄像头/视频文件播放：

```typescript
peer1 = new Peer({ initiator: true, stream: localStream, config: ICE_CONFIG })
peer2 = new Peer({ config: ICE_CONFIG })
peer1.on('signal', (data) => peer2.signal(data))
peer2.on('signal', (data) => peer1.signal(data))
```

**注意**：离线运行不需要 STUN/TURN，外网场景需手动配置 `iceServers`。

### AI 检测集成

主进程通过 IPC 接受用户路径后启动 Python FastAPI 服务器（`startPythonServer(path)`），渲染器通过 HTTP 发送视频帧：

```typescript
// Dashboard.vue: 捕获帧 -> Base64 -> POST /detect
const imageData = canvas.toDataURL('image/jpeg', 0.8)
const result = await fetch('http://127.0.0.1:8000/detect', {
  method: 'POST',
  body: JSON.stringify({ image: imageData })
})
```

检测框由 `DetectionOverlay.vue` 在 Canvas 上绘制，颜色根据 `team` 字段自动映射（红/蓝/中立）。

**新功能**：

- 用户手动控制后端服务器启动（非自动）
- 实时服务器状态显示：未启动/启动中/已启动/运行中/异常
- 带脉冲动画的状态徽章
- **跨组件状态同步**：主进程通过 IPC 广播服务器状态给所有窗口

```typescript
// 主进程启动/停止服务器时广播状态
if (mainWindow) {
  mainWindow.webContents.send('python-server-status', 'running')
}

// Dashboard.vue 监听状态变化
if (window.api?.onPythonServerStatus) {
  window.api.onPythonServerStatus((status: string) => {
    detectionServerStatus.value = status
  })
}
```

### 设置持久化

主进程使用 `app.getPath('userData')` 存储 `settings.json`：

```typescript
function readSettings(): Record<string, unknown> {
  /* JSON.parse */
}
function writeSettings(data: Record<string, unknown>): void {
  /* writeFileSync */
}
```

机器人型号从 `resources/RoboSelect.yaml` 加载，通过 `window.api.getRobotTypes()` 暴露。

## 🔌 IPC 模式指南

### 新增 IPC 的标准流程

1. **主进程** (`src/main/index.ts`): 添加 `ipcMain.handle` / `ipcMain.on` 监听器
2. **预加载** (`src/preload/index.ts`): 在 `api` 对象中暴露方法
3. **类型声明** (`src/preload/index.d.ts`): 同步更新 `RobotAPI` 接口
4. **渲染器**: 调用 `window.api.yourMethod()`

**示例**（文件/文件夹选择）：

```typescript
// main/index.ts
ipcMain.handle('select-directory', async () => {
  const result = await dialog.showOpenDialog({ properties: ['openDirectory'] })
  if (result.canceled || !result.filePaths.length) return ''
  return result.filePaths[0]
})

ipcMain.handle('select-file', async () => {
  const result = await dialog.showOpenDialog({ properties: ['openFile'] })
  if (result.canceled || !result.filePaths.length) return ''
  return result.filePaths[0]
})

// preload/index.ts
const api: RobotAPI = {
  selectDirectory: () => ipcRenderer.invoke('select-directory'),
  selectFile: () => ipcRenderer.invoke('select-file')
}

// preload/index.d.ts
export interface RobotAPI {
  selectDirectory: () => Promise<string>
  selectFile: () => Promise<string>
}
```

**示例**（事件监听 - 服务器状态广播）：

```typescript
// main/index.ts - 主进程广播事件
ipcMain.handle('start-python-server', async (_event, pythonProjectPath: string) => {
  stopPythonServer()
  startPythonServer(pythonProjectPath)

  // 广播状态给所有窗口
  if (mainWindow) {
    mainWindow.webContents.send('python-server-status', 'running')
  }

  return { success: true }
})

// preload/index.ts - 暴露监听方法
const api: RobotAPI = {
  onPythonServerStatus: (callback: (status: string) => void) => {
    const listener = (_event: IpcRendererEvent, status: string): void => callback(status)
    ipcRenderer.on('python-server-status', listener)
    return () => {
      ipcRenderer.removeListener('python-server-status', listener)
    }
  }
}

// preload/index.d.ts - 类型声明
export interface RobotAPI {
  onPythonServerStatus: (callback: (status: string) => void) => () => void
}

// Dashboard.vue - 渲染器监听
if (window.api?.onPythonServerStatus) {
  window.api.onPythonServerStatus((status: string) => {
    console.log('[服务器状态变化]', status)
    detectionServerStatus.value = status
  })
}
```

**示例**（边界框数据）：

```typescript
// main/index.ts
ipcMain.handle('get-boundary-corners', () => {
  return readSettings()['boundaryCorners']
})

// preload/index.ts
const api: RobotAPI = {
  getBoundaryCorners: () => ipcRenderer.invoke('get-boundary-corners')
}

// preload/index.d.ts
export interface RobotAPI {
  getBoundaryCorners: () => Promise<{ x: number; y: number }[] | undefined>
}
```

### IPC 安全约束

- 监听函数必须返回清理闭包（见 `onMaximizedStateChanged`）
- 禁止传递 Node 对象（`fs.ReadStream`、`Buffer` 等需序列化）
- 渲染器**绝不**直接 `require('fs')` 或 `import crypto`

## 🛠️ 开发工作流

### 常用命令（PowerShell）

```powershell
npm run dev          # 启动 Electron + Vite 热重载（自动启动 Python 服务）
npm run typecheck    # 类型检查（主进程 + 渲染器）
npm run lint         # ESLint 检查
npm run format       # Prettier 格式化
npm run build:win    # 构建 Windows 可执行文件（out/ 目录）
```

### Python 服务调试

主进程在 `app.ready` 时调用 `startPythonServer()`，默认使用 `server/test_server.py`（模拟检测）：

```typescript
pythonProcess = spawn('python', ['server/test_server.py'], {
  cwd: 'e:\\desktop\\WebVision\\RM2025-Radar-Algorithm',
  shell: true, // 必须！PowerShell 需要 shell 解析 python 命令
  stdio: ['ignore', 'pipe', 'pipe']
})
```

切换到生产服务器：修改 `spawn` 调用为 `['python', '-m', 'uvicorn', 'server.api_server:app']`。

### 日志系统

`console.*` 被重定向至 `store/log.ts`，限制 200 条记录：

```typescript
import { addLog } from '@renderer/store/log'
addLog('warn', '检测服务启动失败', error) // 自动时间戳 + 类型
```

## 🎨 UI 层约定

### 视图结构

- `Dashboard.vue`: WebRTC 视频 + 检测覆盖层 + HUD（准星、枪口热量）
- `Settings.vue`: 机器人型号选择、IP/串口配置、F11 快捷键开关
- `Telemetry.vue`: 边界框绘制（通过 `window.api.setBoundaryCorners` 持久化）

### 快捷键映射

在视图的 `onMounted` 中绑定 `keydown` 事件：

```typescript
// Dashboard.vue
function handleKeyPress(e: KeyboardEvent) {
  if (e.key === 'c' || e.key === 'C') connectWebRTC()
  if (e.key === 'd' || e.key === 'D') toggleDetection()
  if (e.key === 'p' || e.key === 'P') isSettingsVisible.value = !isSettingsVisible.value
}
```

## 🚨 常见陷阱

1. **Vite 缓存问题**: 删除 `node_modules/.vite` 后重启 `npm run dev`
2. **Python 编码错误**: 避免在 Python 输出中使用 emoji（已移除）
3. **检测框缩放**: `DetectionOverlay.vue` 需根据 `videoWidth/videoHeight` 计算 `scaleX/scaleY`
4. **crypto 随机数**: WebRTC 必须用 `window.secureRandom.getRandomValues()`，不能用浏览器 `crypto`
5. **DevTools 噪声**: `Autofill.*` 报错可忽略（Electron 已知问题）

## 📦 依赖说明

- `simple-peer`: WebRTC 封装，注意 `@types/simple-peer` 版本匹配
- `vite-plugin-node-polyfills`: 为渲染器提供 `Buffer`、`crypto` 等 Node 模块（见 `electron.vite.config.ts`）
- `js-yaml`: 解析 `RoboSelect.yaml`
- `electron-builder`: 打包工具（配置在 `electron-builder.yml`）

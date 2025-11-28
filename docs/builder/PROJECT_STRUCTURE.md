# 📁 项目结构说明

## 目录结构

```
shark_client_vue/
├── .github/                    # GitHub 配置
│   └── copilot-instructions.md # AI 代理开发指南
├── build/                      # 构建资源
│   └── entitlements.mac.plist  # macOS 权限配置
├── docs/                       # 📚 文档目录
│   ├── QUICKSTART.md           # 快速开始
│   ├── DETECTION_INTEGRATION.md # AI 检测集成
│   └── PROJECT_STRUCTURE.md    # 本文件
├── public/                     # 公共静态资源
├── resources/                  # 应用资源
│   ├── SHARK_pre.png           # Logo
│   ├── SHARK.ico               # 图标
│   ├── RoboSelect.yaml         # 机器人配置
│   ├── Map.png                 # 地图资源
│   └── splash.html             # 启动画面
├── src/                        # 源代码
│   ├── main/                   # 🔧 主进程
│   │   ├── index.ts            # 窗口管理、Python 子进程、IPC 处理
│   │   └── shm-bridge.ts       # Named Pipe 通信桥接模块
│   ├── preload/                # 🔒 预加载层
│   │   ├── index.ts            # contextBridge API 实现
│   │   └── index.d.ts          # TypeScript 类型定义
│   └── renderer/               # 🎨 渲染器进程
│       ├── index.html          # 入口 HTML
│       └── src/
│           ├── App.vue         # 根组件
│           ├── main.ts         # Vue 应用入口
│           ├── env.d.ts        # 环境类型定义
│           ├── assets/         # 样式资源
│           │   ├── base.css    # 基础样式
│           │   ├── main.css    # 主样式
│           │   └── modals.css  # 弹窗样式
│           ├── components/     # 🧩 UI 组件
│           │   ├── TitleBar.vue           # 自定义标题栏
│           │   ├── HudPanel.vue           # HUD 面板
│           │   ├── DetectionOverlay.vue   # 检测框覆盖层
│           │   ├── CrosshairSettings.vue  # 准星配置
│           │   ├── StatusBar.vue          # 状态栏
│           │   ├── Versions.vue           # 版本信息
│           │   └── ConfirmationDialog.vue # 确认对话框
│           ├── views/          # 📄 页面视图
│           │   ├── Dashboard.vue      # 主界面 - WebRTC + AI 检测
│           │   ├── Telemetry.vue      # 遥测页 - 小地图
│           │   ├── Settings.vue       # 设置页
│           │   └── CanCalculator.vue  # CAN 总线计算器
│           ├── store/          # 📦 状态管理
│           │   ├── log.ts      # 日志存储
│           │   ├── panels.ts   # 面板状态
│           │   └── gpu-encoder.ts # GPU 编码器状态
│           └── shims/          # 🔧 Polyfills
│               └── secure-random.js # 安全随机数 shim
├── .editorconfig               # 编辑器配置
├── .eslintcache                # ESLint 缓存（git ignored）
├── .gitignore                  # Git 忽略文件
├── .npmrc                      # npm 配置
├── .prettierignore             # Prettier 忽略
├── .prettierrc.yaml            # Prettier 配置
├── dev-app-update.yml          # 开发更新配置
├── electron-builder.yml        # Electron 打包配置
├── electron.vite.config.ts     # Vite 构建配置
├── eslint.config.mjs           # ESLint 配置
├── package.json                # 项目配置和依赖
├── README.md                   # 项目主文档
├── tsconfig.json               # TypeScript 配置
├── tsconfig.node.json          # Node 环境 TS 配置
└── tsconfig.web.json           # Web 环境 TS 配置
```

## 核心模块说明

### 🔧 主进程 (Main Process)

**文件**: `src/main/index.ts`

**职责**:

- 窗口生命周期管理
- Python 子进程管理（AI 检测服务）
- IPC 通信处理
- 文件系统操作
- 系统级功能（全局快捷键、协议注册）

**关键功能**:

- `createWindow()`: 创建主窗口
- `startPythonServer()`: 启动检测服务
- `stopPythonServer()`: 停止检测服务（使用 taskkill 强制终止进程树）
- `readSettings()` / `writeSettings()`: 设置持久化

### � Named Pipe 通信 (shm-bridge.ts)

**文件**: `src/main/shm-bridge.ts`

**职责**:

- 高性能 Named Pipe / Unix Socket 通信
- 替代 HTTP 实现 < 1ms 延迟
- Pipe 服务器进程生命周期管理
- 二进制协议帧传输

**协议格式**:

```
[4字节总长度][16字节Header][JSON配置][JPEG数据]
Header: magic(4) + frameId(8) + configLen(4)
```

**暴露的 IPC**:

- `shm-connect`: 连接到 Pipe 服务器
- `shm-disconnect`: 断开连接
- `shm-detect`: 发送 JPEG 帧进行检测
- `pipe-server-start`: 启动 Pipe 服务器
- `pipe-server-stop`: 停止 Pipe 服务器

### �🔒 预加载层 (Preload)

**文件**: `src/preload/index.ts`, `src/preload/index.d.ts`

**职责**:

- 通过 `contextBridge` 安全暴露 API 给渲染器
- 提供 IPC 通信桥接
- 提供安全的随机数生成（WebRTC 需要）

**暴露的 API**:

- `window.api.*`: 应用功能 API
- `window.electron.*`: Electron 工具 API
- `window.secureRandom.*`: 安全随机数 API

### 🎨 渲染器 (Renderer)

#### 页面视图 (Views)

1. **Dashboard.vue** - 主界面
   - WebRTC 视频流
   - AI 目标检测
   - 自定义准星
   - 枪口热量显示

2. **Telemetry.vue** - 遥测界面
   - 实时小地图
   - 机器人位置追踪（带插值动画）
   - 边界框绘制

3. **Settings.vue** - 设置界面
   - F11 快捷键开关
   - 连接配置
   - 版本信息

4. **CanCalculator.vue** - CAN 总线计算器
   - CAN 帧负载计算
   - 位流可视化

#### UI 组件 (Components)

- **TitleBar**: 自定义窗口标题栏（最小化、最大化、关闭）
- **HudPanel**: 可拖拽的 HUD 面板容器
- **DetectionOverlay**: 车辆跟踪 HUD 绘制（十字准心、虚线连接、血量指示条、车辆编号）
- **CrosshairSettings**: 准星配置面板（支持 CS2 风格参数）
- **StatusBar**: 机器人状态栏
- **Versions**: Electron/Chromium/Node 版本显示
- **ConfirmationDialog**: 确认对话框

## 数据流

### 跨组件状态同步

**服务器状态广播机制**：

```
Settings.vue (启动服务器)
    ↓ IPC invoke
主进程 (startPythonServer)
    ↓ webContents.send (广播)
Dashboard.vue (状态监听)
    ↓ 更新 detectionServerStatus
状态徽章实时显示
```

**实现方式**：

- 主进程：通过 `mainWindow.webContents.send('python-server-status', status)` 广播
- 预加载层：暴露 `onPythonServerStatus(callback)` 监听方法
- 渲染器：组件通过 `window.api.onPythonServerStatus()` 订阅状态变化

### WebRTC 视频流

```
摄像头/视频文件
    ↓
simple-peer (本地双 peer 回环)
    ↓
<video> 元素
    ↓
Canvas 捕获帧 → Base64 → Python API
```

### AI 检测流程

#### HTTP 模式（兼容）

```
Dashboard.vue
    ↓ (HTTP POST)
Python FastAPI (127.0.0.1:8000/detect)
    ↓ (ONNX 推理)
JSON 响应 (检测框)
    ↓
DetectionOverlay.vue (Canvas 绘制)
```

#### Named Pipe 模式（高性能）

```
Dashboard.vue (捕获帧)
    ↓ (IPC: shm-detect)
shm-bridge.ts (主进程)
    ↓ (Named Pipe 二进制协议)
pipe_server.py (Python)
    ↓ (ONNX 推理)
JSON 响应 (检测框)
    ↓
DetectionOverlay.vue (车辆跟踪 HUD)
```

**延迟对比**:

- HTTP: ~50-100ms
- Named Pipe: ~15-30ms (含推理)

### 设置持久化

```
渲染器修改配置
    ↓ (IPC)
主进程 writeSettings()
    ↓
app.getPath('userData')/settings.json
```

## 开发规范

### 新增 IPC API 流程

1. **主进程** (`src/main/index.ts`): 添加 `ipcMain.handle` / `ipcMain.on`
2. **预加载** (`src/preload/index.ts`): 在 `api` 对象中暴露方法
3. **类型** (`src/preload/index.d.ts`): 更新 `RobotAPI` 接口
4. **渲染器**: 调用 `window.api.yourMethod()`

### 代码风格

- 使用 Prettier 格式化（`npm run format`）
- ESLint 检查（`npm run lint`）
- TypeScript 严格模式
- 提交前运行 `npm run typecheck`

## 构建产物

- **开发**: `dist/` - Vite 构建输出（git ignored）
- **打包**: `out/` - Electron Builder 输出（git ignored）

## 清理命令

```bash
# 清理所有构建产物
npm run clean

# 或手动删除
Remove-Item dist, out, .eslintcache -Force -Recurse
```

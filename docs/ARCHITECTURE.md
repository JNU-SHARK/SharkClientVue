# 🏗️ 架构设计说明

> 本文档详细描述 SharkClient 的完整技术栈、架构设计思路和数据流向

## 技术栈总览

### 核心框架

| 技术 | 版本 | 用途 |
|------|------|------|
| **Electron** | 38.7.1 | 跨平台桌面应用框架 |
| **Vue 3** | 3.5.21 | 响应式前端框架（Composition API） |
| **TypeScript** | 5.9.2 | 类型安全的 JavaScript 超集 |
| **Vite** | 7.1.6 | 下一代前端构建工具 |
| **electron-vite** | 4.0.1 | Electron + Vite 集成方案 |

### 状态管理

| 技术 | 版本 | 用途 |
|------|------|------|
| **Pinia** | 3.0.4 | Vue 3 官方状态管理库 |

### 3D 渲染

| 技术 | 版本 | 用途 |
|------|------|------|
| **Three.js** | 0.181.2 | WebGL 3D 渲染库 |
| **Rapier 3D** | 0.19.3 | Rust 物理引擎 (WASM) |
| **Ammo.js** | - | Bullet 物理引擎 (WASM) |

### 通信协议

| 技术 | 版本 | 用途 |
|------|------|------|
| **MQTT.js** | 5.14.1 | MQTT 客户端 |
| **Aedes** | 0.51.3 | 内嵌 MQTT Broker |
| **Protobuf.js** | 7.5.4 | Protocol Buffers 序列化 |
| **simple-peer** | 9.11.1 | WebRTC 封装库 |
| **ws** | 8.18.3 | WebSocket 库 |

### 数据处理

| 技术 | 版本 | 用途 |
|------|------|------|
| **js-yaml** | 4.1.0 | YAML 配置解析 |
| **lz4js** | 0.2.0 | LZ4 压缩 |
| **zstd-codec** | 0.1.5 | Zstd 压缩 |
| **ffmpeg-static** | 5.3.0 | 视频处理 |

### AI 后端 (Python)

| 技术 | 用途 |
|------|------|
| **FastAPI** | 高性能 Web 框架 |
| **ONNX Runtime** | 跨平台推理引擎 |
| **TensorRT** | NVIDIA GPU 加速 |
| **Ultralytics** | YOLOv12 模型 |

---

## 架构设计思路

### Electron 三层架构

SharkClient 采用 Electron 推荐的三层架构设计：

```
┌─────────────────────────────────────────────────────────────────────┐
│                        渲染器进程 (Renderer)                          │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │                    Vue 3 应用层                               │   │
│  │  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐    │   │
│  │  │Dashboard │  │ Settings │  │MapView3D │  │Telemetry │    │   │
│  │  │ (主界面)  │  │ (设置)   │  │ (3D地图) │  │ (遥测)   │    │   │
│  │  └────┬─────┘  └────┬─────┘  └────┬─────┘  └────┬─────┘    │   │
│  │       │             │             │             │           │   │
│  │  ┌────┴─────────────┴─────────────┴─────────────┴────┐     │   │
│  │  │              Pinia Store 状态管理层                │     │   │
│  │  │  ┌───────────┐ ┌───────────┐ ┌───────────┐       │     │   │
│  │  │  │ dashboard │ │ mqtt_data │ │hud-templates│       │     │   │
│  │  │  │  (UI状态) │ │(协议数据) │ │(HUD配置)  │       │     │   │
│  │  │  └───────────┘ └───────────┘ └───────────┘       │     │   │
│  │  │  ┌───────────┐ ┌───────────┐ ┌───────────┐       │     │   │
│  │  │  │  panels   │ │widget-styles│ │   log    │       │     │   │
│  │  │  │(面板注册) │ │(组件样式) │ │ (日志)   │       │     │   │
│  │  │  └───────────┘ └───────────┘ └───────────┘       │     │   │
│  │  └───────────────────────────────────────────────────┘     │   │
│  └─────────────────────────────────────────────────────────────┘   │
└─────────────────────────────┬───────────────────────────────────────┘
                              │
                     contextBridge (安全桥接)
                              │
┌─────────────────────────────┴───────────────────────────────────────┐
│                        预加载层 (Preload)                            │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │                    API 暴露层                                 │   │
│  │  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐           │   │
│  │  │ window.api  │ │window.electron│ │secureRandom │           │   │
│  │  │  (应用API)  │ │  (系统API)  │ │(安全随机数) │           │   │
│  │  └─────────────┘ └─────────────┘ └─────────────┘           │   │
│  └─────────────────────────────────────────────────────────────┘   │
└─────────────────────────────┬───────────────────────────────────────┘
                              │
                     IPC 通信 (ipcMain.handle / ipcMain.on)
                              │
┌─────────────────────────────┴───────────────────────────────────────┐
│                        主进程 (Main Process)                         │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │                    核心服务层                                 │   │
│  │  ┌───────────┐ ┌───────────┐ ┌───────────┐ ┌───────────┐   │   │
│  │  │  窗口管理  │ │Python子进程│ │ MQTT服务  │ │ UDP桥接   │   │   │
│  │  │BrowserWindow│ │ 检测服务  │ │Aedes Broker│ │ 图传解码  │   │   │
│  │  └───────────┘ └───────────┘ └───────────┘ └───────────┘   │   │
│  │  ┌───────────┐ ┌───────────┐ ┌───────────┐ ┌───────────┐   │   │
│  │  │ Pipe桥接  │ │ 信令服务器 │ │ 文件系统  │ │ 设置持久化│   │   │
│  │  │Named Pipe │ │WebRTC信令 │ │  读/写   │ │  JSON   │   │   │
│  │  └───────────┘ └───────────┘ └───────────┘ └───────────┘   │   │
│  └─────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────┘
```

### 设计原则

#### 1. 进程隔离与安全

- **主进程**：拥有完整 Node.js 权限，处理系统级操作
- **预加载层**：作为安全桥梁，通过 `contextBridge` 选择性暴露 API
- **渲染器**：运行在沙箱中，只能通过预定义 API 访问系统资源

```typescript
// 预加载层安全暴露示例
contextBridge.exposeInMainWorld('api', {
  selectFile: () => ipcRenderer.invoke('select-file'),
  // 不暴露: fs.readFile, child_process.spawn 等危险 API
})
```

#### 2. 状态管理分层

使用 Pinia 实现分层状态管理：

| Store | 职责 | 数据来源 |
|-------|------|---------|
| `dashboard` | UI 交互状态 | 用户操作 |
| `mqtt_data` | 比赛数据 | MQTT 协议 |
| `hud-templates` | HUD 配置 | XML 文件 |
| `panels` | 运行时面板位置 | 组件注册 |

#### 3. 组件化设计

采用 Vue 3 Composition API 的组件化设计：

```
Dashboard.vue (主容器)
├── VideoSourceManager.vue (视频管理)
├── DetectionService.vue (检测服务)
├── HudPanel.vue[] (HUD 面板)
│   ├── PanelWidgetContainer.vue
│   │   └── DataBar/DataRing/... (可视化组件)
│   └── HudContextMenu.vue
├── DrawingLayer.vue (绘图层)
└── DetectionOverlay.vue (检测框)
```

---

## 数据流向详解

### 1. MQTT 数据流

完整的 MQTT 数据流从服务器到 UI 渲染：

```
┌─────────────────┐
│   比赛服务器    │
│  (数据源)       │
└────────┬────────┘
         │ MQTT Publish
         ▼
┌─────────────────┐     ┌─────────────────┐
│ 外部 MQTT Broker│ OR  │ 内置 Aedes Broker│
│  (远程模式)     │     │  (本地模式)      │
└────────┬────────┘     └────────┬────────┘
         │                       │
         └───────────┬───────────┘
                     ▼
         ┌─────────────────────┐
         │  mqtt-service.ts    │ ← 主进程
         │  - 连接管理         │
         │  - 订阅 rm/# 主题   │
         │  - Protobuf 解码    │
         └──────────┬──────────┘
                    │ IPC (webContents.send)
                    ▼
         ┌─────────────────────┐
         │  mqtt_data Store    │ ← 渲染器
         │  - 响应式数据存储   │
         │  - 机器人数据聚合   │
         │  - 事件历史管理     │
         └──────────┬──────────┘
                    │ reactive / computed
                    ▼
         ┌─────────────────────┐
         │   Vue 组件          │
         │  - MessageList      │
         │  - RobotStatus      │
         │  - DataBar (MQTT绑定)│
         └─────────────────────┘
```

**消息类型映射**:

```typescript
// 下行消息 (服务器 → 客户端)
const CLIENT_DOWN_MESSAGES = [
  'GameStatus',           // 比赛状态
  'GlobalUnitStatus',     // 全局单位状态
  'RobotStaticStatus',    // 机器人静态属性
  'RobotDynamicStatus',   // 机器人动态状态
  'RobotPosition',        // 机器人位置
  'Buff', 'PenaltyInfo',  // Buff 和惩罚
  // ... 共 24 种消息
]
```

### 2. 视频检测流

视频采集到 AI 检测结果的完整流程：

```
┌─────────────────┐   ┌─────────────────┐   ┌─────────────────┐
│     摄像头      │   │   本地视频文件   │   │   UDP 图传     │
└────────┬────────┘   └────────┬────────┘   └────────┬────────┘
         │                     │                     │
         └─────────────────────┼─────────────────────┘
                               ▼
                 ┌─────────────────────────┐
                 │  VideoSourceManager.vue │
                 │  - MediaStream 管理      │
                 │  - WebRTC 本地回环       │
                 └────────────┬────────────┘
                              │
                              ▼
                 ┌─────────────────────────┐
                 │     <video> 元素        │
                 │  - 实时视频播放         │
                 └────────────┬────────────┘
                              │ Canvas 帧捕获
                              ▼
                 ┌─────────────────────────┐
                 │  DetectionService.vue   │
                 │  - 30fps 帧捕获         │
                 │  - Base64 编码          │
                 └────────────┬────────────┘
                              │
              ┌───────────────┼───────────────┐
              │               │               │
              ▼               ▼               ▼
    ┌─────────────┐  ┌─────────────┐  ┌─────────────┐
    │ HTTP REST   │  │ Named Pipe  │  │ Unix Socket │
    │  (兼容)     │  │ (Windows)   │  │ (Linux/Mac) │
    └──────┬──────┘  └──────┬──────┘  └──────┬──────┘
           │                │                │
           └────────────────┼────────────────┘
                            ▼
              ┌─────────────────────────────┐
              │     Python FastAPI         │
              │  - ONNX Runtime 推理       │
              │  - YOLOv12 检测            │
              │  - TensorRT/CUDA/CPU       │
              └────────────┬───────────────┘
                           │ JSON Response
                           ▼
              ┌─────────────────────────────┐
              │   DetectionOverlay.vue     │
              │  - Canvas 高 DPI 渲染      │
              │  - 红/蓝队伍颜色           │
              │  - 血量条绘制              │
              └─────────────────────────────┘
```

**通信协议选择**:

| 模式 | 延迟 | 使用场景 |
|------|------|---------|
| HTTP REST | ~10ms | 兼容模式，简单部署 |
| Named Pipe | <1ms | Windows 高性能模式 |
| Unix Socket | <1ms | Linux/macOS 高性能模式 |

### 3. HUD 配置流

HUD 面板从 XML 加载到用户编辑保存的完整流程：

```
┌─────────────────────────┐
│ resources/HUDPanel/*.xml │ ← 启动时加载
└────────────┬────────────┘
             │ XML 解析
             ▼
┌─────────────────────────┐
│  hud-templates Store    │
│  - templates[]          │
│  - loadTemplates()      │
│  - saveTemplate()       │
└────────────┬────────────┘
             │ reactive
             ▼
┌─────────────────────────┐
│     HudPanel.vue        │
│  - 位置/尺寸管理        │
│  - 拖拽/缩放            │
│  - defineExpose()       │
└────────────┬────────────┘
             │
             ▼
┌─────────────────────────┐
│ PanelWidgetContainer.vue│
│  - 组件数组管理         │
│  - MQTT 数据绑定        │
│  - 公式计算             │
└────────────┬────────────┘
             │ 用户编辑
             ▼
┌─────────────────────────┐
│   编辑模式交互          │
│  - 组件拖拽/调整        │
│  - 右键菜单配置         │
│  - MQTT 数据源选择      │
└────────────┬────────────┘
             │ watch(isHudInteractive)
             ▼
┌─────────────────────────┐
│   savePanelWidgets()    │
│  - 构建 XML 内容        │
│  - IPC 保存文件         │
└─────────────────────────┘
```

**组件数据绑定**:

```typescript
// WidgetInstance 接口
interface WidgetInstance {
  id: string
  styleId: string           // 'data-bar-basic', 'data-ring-basic', ...
  position: { x, y }
  size: { width, height }
  props: Record<string, unknown>
  mqttBinding?: string      // 'gameStatus.redScore'
  unit?: string             // '分', '°C', '%'
  formula?: string          // 'value * 100'
}

// 数据处理流程
const mqttValue = getMqttValue(widget.mqttBinding)   // 从 store 获取
const func = new Function('value', `return ${widget.formula}`)
const displayValue = func(mqttValue)                  // 应用公式
```

### 4. 3D 地图渲染流

Three.js 场地渲染和机器人追踪流程：

```
┌─────────────────────────┐
│ resources/models/map/   │
│  rmuc2026.glb           │ ← 预加载
└────────────┬────────────┘
             │ GLTFLoader
             ▼
┌─────────────────────────┐
│    MapView3D.vue        │
│  - Scene 初始化         │
│  - 相机/灯光设置        │
│  - OrbitControls        │
└────────────┬────────────┘
             │
      ┌──────┴──────┐
      │             │
      ▼             ▼
┌───────────┐  ┌───────────┐
│场地模型    │  │ 机器人    │
│  - GLB    │  │  - 位置   │
│  - 边界墙 │  │  - 姿态   │
│  - 地形   │  │  - 血量   │
└───────────┘  └─────┬─────┘
                     │ mqtt_data Store
                     ▼
        ┌─────────────────────────┐
        │   RobotManager.ts       │
        │  - 位置插值动画         │
        │  - 颜色标识 (红/蓝)     │
        │  - 血量条 3D 显示       │
        └─────────────────────────┘
```

---

## 模块间通信

### IPC 通信模式

#### 1. 请求-响应模式 (invoke/handle)

```typescript
// 主进程
ipcMain.handle('select-file', async () => {
  const result = await dialog.showOpenDialog({ properties: ['openFile'] })
  return result.filePaths[0] || ''
})

// 预加载层
const api = {
  selectFile: () => ipcRenderer.invoke('select-file')
}

// 渲染器
const path = await window.api.selectFile()
```

#### 2. 事件广播模式 (send/on)

```typescript
// 主进程 - 广播服务器状态
mainWindow.webContents.send('python-server-status', 'running')

// 预加载层 - 暴露监听方法
const api = {
  onPythonServerStatus: (callback) => {
    const listener = (_event, status) => callback(status)
    ipcRenderer.on('python-server-status', listener)
    return () => ipcRenderer.removeListener('python-server-status', listener)
  }
}

// 渲染器 - 订阅事件
const unsubscribe = window.api.onPythonServerStatus((status) => {
  detectionServerStatus.value = status
})
onUnmounted(unsubscribe) // 组件卸载时取消订阅
```

### 组件间通信

#### 1. Props/Emit (父子组件)

```vue
<!-- 父组件 -->
<HudPanel 
  :template="template"
  @position-changed="handlePositionChange"
/>

<!-- 子组件 -->
const emit = defineEmits(['position-changed'])
emit('position-changed', { x, y })
```

#### 2. Pinia Store (跨组件)

```typescript
// 任意组件读取
const mqttStore = useMqttDataStore()
const redScore = computed(() => mqttStore.gameStatus.redScore)

// 任意组件修改
mqttStore.updateGameStatus(newStatus)
```

#### 3. 面板注册表 (运行时)

```typescript
// panels.ts - 注册面板
export const panelRegistry = new Map<string, PanelInfo>()

// HudPanel.vue - 注册
registerPanelInfo(template.value.id, {
  getPosition: () => ({ x: panelX.value, y: panelY.value }),
  setPosition: (pos) => { panelX.value = pos.x; panelY.value = pos.y }
})

// Dashboard.vue - 保存配置时读取
const positions = getAllPanelPositions()
```

---

## 性能优化策略

### 1. 渲染优化

- **虚拟列表**: 消息列表使用虚拟滚动
- **Canvas 离屏渲染**: 检测框在 OffscreenCanvas 绘制
- **requestAnimationFrame**: 动画使用 RAF 而非 setInterval
- **computed 缓存**: 复杂计算使用 Vue computed 缓存

### 2. 内存管理

- **日志限制**: 最多保留 200 条
- **消息历史限制**: MQTT 消息最多 200 条
- **事件历史限制**: 比赛事件最多 100 条
- **图片懒加载**: 3D 模型预加载，按需显示

### 3. 进程通信优化

- **批量更新**: MQTT 消息批量发送到渲染器
- **节流防抖**: 高频事件使用 throttle/debounce
- **Named Pipe**: 检测通信使用高速管道

### 4. GPU 加速

```typescript
// Linux GPU 优化配置
app.commandLine.appendSwitch('enable-gpu-rasterization')
app.commandLine.appendSwitch('enable-zero-copy')
app.commandLine.appendSwitch('enable-accelerated-video-decode')
app.commandLine.appendSwitch('enable-features', 'Vulkan,VaapiVideoDecoder')
```

---

## 安全设计

### 1. 进程隔离

- 渲染器启用 `contextIsolation: true`
- 禁用 `nodeIntegration`
- 预加载脚本白名单暴露 API

### 2. 公式安全执行

```typescript
// ❌ 禁止使用 eval (CSP 违规)
eval(widget.formula)

// ✅ 使用 Function 构造器 (CSP 安全)
const func = new Function('value', `return ${widget.formula}`)
const result = func(mqttValue)
```

### 3. 文件系统访问

- 只通过 IPC 进行文件操作
- 路径验证防止目录遍历
- 用户数据存储在 `app.getPath('userData')`

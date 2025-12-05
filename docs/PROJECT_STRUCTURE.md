# 📁 项目结构说明

> 本文档详细描述 SharkClient 的完整目录结构和模块职责

## 目录结构总览

```
SharkClientVue/
├── .github/                        # GitHub 配置
│   └── copilot-instructions.md     # AI 代理开发指南
├── build/                          # 构建资源
│   └── entitlements.mac.plist      # macOS 权限配置
├── docs/                           # 📚 文档目录
│   ├── ARCHITECTURE.md             # 架构设计说明
│   ├── PROJECT_STRUCTURE.md        # 本文件
│   ├── USER_GUIDE.md               # 用户使用手册
│   ├── CONFIG_REFERENCE.md         # 配置文件说明
│   ├── QUICKSTART.md               # 快速开始
│   ├── DETECTION_INTEGRATION.md    # AI 检测集成
│   ├── 3D_VIEW_GUIDE.md            # 3D 地图指南
│   ├── PANEL_WIDGET_SYSTEM_GUIDE.md # HUD 系统指南
│   ├── WIDGET_MQTT_CONFIG_GUIDE.md # MQTT 绑定指南
│   ├── DRAWING_LAYER_GROUP_GUIDE.md # 绘图层指南
│   ├── MQTT_PROTOCOL_UPDATE_GUIDE.md # MQTT 协议说明
│   ├── LOW_HEALTH_VIGNETTE_GUIDE.md # 低血量效果
│   └── ...                         # 其他功能文档
├── public/                         # 公共静态资源
├── resources/                      # 应用资源文件
│   ├── SHARK.ico                   # 应用图标
│   ├── SHARK.png                   # 应用 Logo
│   ├── SHARK_pre.png               # 预览 Logo
│   ├── splash.html                 # 启动画面
│   ├── RoboSelect.yaml             # 机器人选择列表
│   ├── RobotConfig.yaml            # 机器人配置映射
│   ├── MessageMQTTConfig.yaml      # MQTT 消息配置
│   ├── Map.png                     # 2D 地图资源
│   ├── ammo.wasm.js                # Ammo.js 物理引擎
│   ├── CustomByteBlockConfigs/     # 自定义数据块配置
│   │   ├── hero.proto/.xml         # 英雄机器人
│   │   ├── infantry.proto/.xml     # 步兵机器人
│   │   ├── engineer.proto/.xml     # 工程机器人
│   │   ├── sentry.proto/.xml       # 哨兵机器人
│   │   ├── drone.proto/.xml        # 无人机
│   │   ├── balance.proto/.xml      # 平衡步兵
│   │   └── radar.proto/.xml        # 雷达站
│   ├── CustomData/                 # 自定义数据协议
│   │   ├── Settings.xml            # 数据类型定义
│   │   ├── Template.proto          # Proto 模板
│   │   └── ReceiveDataBlock.proto  # 接收数据块
│   ├── CustomElement/              # 绘图层预设模板
│   │   ├── Basic/                  # 基础图形（边框、准星）
│   │   ├── Dynamic/                # 动态组件（血量指示器）
│   │   └── Fix/                    # 固定元素（警告区域）
│   ├── DashboardConfig/            # Dashboard 界面配置
│   ├── HUDPanel/                   # HUD 面板 XML 模板
│   │   ├── VehicleAttitude.xml     # 车辆姿态面板
│   │   ├── ModuleStatus.xml        # 模块状态面板
│   │   ├── RobotStatus.xml         # 本车状态面板
│   │   ├── WeaponStatus.xml        # 武器状态面板
│   │   ├── PitchIndicator.xml      # 俯仰角指示器
│   │   ├── MiniMap.xml             # 小地图面板
│   │   ├── MessageList.xml         # 消息列表面板
│   │   └── PanelTemplate.xml       # 面板模板
│   ├── MapConfig/                  # 地图边界配置
│   ├── VehiclePhysics/             # 车辆物理配置
│   │   ├── infantry.xml            # 步兵物理参数
│   │   ├── hero.xml                # 英雄物理参数
│   │   └── ...                     # 其他车辆
│   ├── models/                     # 3D 模型资源
│   │   └── map/                    # 场地模型 (GLB)
│   ├── music/                      # 音效资源
│   ├── physics/                    # 物理引擎数据
│   │   └── terrain_data.json       # 地形高度图
│   └── robots_pic/                 # 机器人图片
├── scripts/                        # 脚本工具
│   └── proto_test.js               # Proto 测试脚本
├── src/                            # 源代码目录
│   ├── components/                 # 共享组件 (主进程可用)
│   │   └── Dashboard/              # Dashboard 相关
│   │       ├── constants.ts        # 常量定义
│   │       └── types.ts            # 类型定义
│   ├── main/                       # 🔧 主进程
│   │   ├── index.ts                # 主进程入口
│   │   ├── mqtt-service.ts         # MQTT 服务
│   │   ├── mqtt-protocol.ts        # MQTT 协议解析
│   │   ├── mqtt-protocol-new.ts    # 新版协议
│   │   ├── shm-bridge.ts           # Named Pipe 桥接
│   │   ├── udp-bridge.ts           # UDP 图传桥接
│   │   ├── signaling-server.ts     # WebRTC 信令服务
│   │   └── proto/                  # Protobuf 定义
│   │       └── messages.proto      # 消息协议文件
│   ├── preload/                    # 🔒 预加载层
│   │   ├── index.ts                # API 实现
│   │   └── index.d.ts              # TypeScript 类型
│   └── renderer/                   # 🎨 渲染器进程
│       ├── index.html              # 入口 HTML
│       ├── public/                 # 渲染器静态资源
│       │   └── ammo.wasm.js        # 物理引擎 WASM
│       └── src/
│           ├── App.vue             # 根组件
│           ├── main.ts             # Vue 应用入口
│           ├── env.d.ts            # 环境类型定义
│           ├── assets/             # 样式资源
│           │   ├── base.css        # 基础样式
│           │   ├── main.css        # 主样式
│           │   └── modals.css      # 弹窗样式
│           ├── components/         # 🧩 UI 组件
│           ├── views/              # 📄 页面视图
│           ├── store/              # 📦 状态管理
│           ├── utils/              # 工具函数
│           └── shims/              # Polyfills
├── .editorconfig                   # 编辑器配置
├── .eslintcache                    # ESLint 缓存
├── .gitignore                      # Git 忽略
├── .npmrc                          # npm 配置
├── .prettierignore                 # Prettier 忽略
├── .prettierrc.yaml                # Prettier 配置
├── dev-app-update.yml              # 开发更新配置
├── electron-builder.yml            # Electron 打包配置
├── electron.vite.config.ts         # Vite 构建配置
├── eslint.config.mjs               # ESLint 配置
├── package.json                    # 项目配置和依赖
├── tsconfig.json                   # TypeScript 配置
├── tsconfig.node.json              # Node 环境 TS 配置
└── tsconfig.web.json               # Web 环境 TS 配置
```

---

## 核心模块详解

### 🔧 主进程 (Main Process)

**路径**: `src/main/`

| 文件 | 职责 |
|------|------|
| `index.ts` | 主进程入口：窗口管理、Python 子进程、IPC 处理、文件系统操作 |
| `mqtt-service.ts` | MQTT 服务：连接管理、本地 Broker (Aedes)、消息订阅发布 |
| `mqtt-protocol.ts` | MQTT 协议解析：Protobuf 消息解码、类型映射 |
| `shm-bridge.ts` | Named Pipe 桥接：与 Python 检测服务高速通信 |
| `udp-bridge.ts` | UDP 图传桥接：帧分片重组、H.264/H.265 解析 |
| `signaling-server.ts` | WebRTC 信令服务：分发视频流给其他客户端 |

**关键函数**:

```typescript
// 窗口管理
createWindow(): void
createSplashWindow(): Promise<void>

// Python 服务
startPythonServer(path: string): Promise<boolean>
stopPythonServer(): void

// 设置持久化
readSettings(): Record<string, unknown>
writeSettings(data: Record<string, unknown>): void

// HUD 模板
cleanupEmptyTemplates(): void
```

### 🔒 预加载层 (Preload)

**路径**: `src/preload/`

通过 `contextBridge` 安全暴露 API：

| API 命名空间 | 功能 |
|-------------|------|
| `window.api.*` | 应用功能 API（文件选择、设置、机器人控制等） |
| `window.api.hud.*` | HUD 模板管理 API |
| `window.api.dashboardConfig.*` | Dashboard 配置管理 |
| `window.api.graphic.*` | 绘图预设管理 |
| `window.api.mapConfig.*` | 地图配置管理 |
| `window.electron.*` | Electron 工具 API |
| `window.secureRandom.*` | 安全随机数（WebRTC 需要） |

### 🎨 渲染器 (Renderer)

#### 📄 页面视图 (`views/`)

| 视图 | 文件 | 职责 |
|------|------|------|
| 主界面 | `Dashboard.vue` | WebRTC 视频 + AI 检测 + HUD 系统 + 绘图层 |
| 3D 地图 | `MapView3D.vue` | Three.js 场地渲染 + 机器人追踪 |
| 遥测页 | `Telemetry.vue` | 2D 小地图 + 边界绘制 |
| 设置页 | `Settings.vue` | 机器人配置 + 网络设置 |
| CAN 计算器 | `CanCalculator.vue` | CAN 总线负载计算 |
| 数据配置 | `CustomDataConfig.vue` | 自定义数据块配置 |

#### 🧩 UI 组件 (`components/`)

**Dashboard 子组件** (`Dashboard/`):

| 组件 | 职责 |
|------|------|
| `VideoSourceManager.vue` | 视频源管理（摄像头/文件/UDP） |
| `DetectionService.vue` | AI 检测服务控制 |
| `RobotStateManager.vue` | 机器人状态管理 |
| `PerformanceOptimizer.vue` | 性能优化控制 |
| `ConfigPanels.vue` | 配置面板集合 |
| `DashboardConfigManager.vue` | 界面配置保存/加载 |
| `MiniMap.vue` | 小地图组件 |
| `RoboModeSettings.vue` | 机器人模式设置 |

**HUD 组件**:

| 组件 | 职责 |
|------|------|
| `HudPanel.vue` | 可拖拽 HUD 面板容器 |
| `HudContextMenu.vue` | HUD 右键菜单 |
| `PanelWidgetContainer.vue` | 面板内组件容器 |
| `WidgetContextMenu.vue` | 组件右键菜单 |
| `DrawingLayer.vue` | 绘图层（线/矩形/圆/文本） |

**可视化组件** (`Shared/Styles/`):

| 组件 | 用途 |
|------|------|
| `DataBar.vue` | 线性进度条（分段/双模式） |
| `DataRing.vue` | 环形进度图 |
| `DataNumber.vue` | 大号数字显示 |
| `DataText.vue` | 文本标签 |
| `DataWaveform.vue` | 波形图 |
| `StatusIndicator.vue` | 单状态指示灯 |
| `MultiStatusIndicator.vue` | 多状态指示器 |

**战场辅助组件**:

| 组件 | 职责 |
|------|------|
| `DetectionOverlay.vue` | Canvas 检测框绘制 |
| `CrosshairSettings.vue` | 准星配置面板 |
| `WeaponStatus.vue` | 武器状态显示 |
| `VehicleAttitude.vue` | 车辆姿态指示 |
| `PitchIndicator.vue` | 俯仰角指示器 |
| `MessageList.vue` | 消息/Buff/惩罚列表 |
| `AmmoPurchaseMenu.vue` | 弹药购买菜单 |
| `RemoteAmmoPurchaseMenu.vue` | 远程补弹菜单 |
| `RobotActionHint.vue` | 机器人操作提示 |

**3D 地图组件** (`MapView3D/`):

| 组件/模块 | 职责 |
|----------|------|
| `RobotManager.ts` | 机器人 3D 模型管理 |
| `RobotContextMenu.vue` | 机器人右键菜单 |

**通用组件**:

| 组件 | 职责 |
|------|------|
| `TitleBar.vue` | 自定义窗口标题栏 |
| `StatusBar.vue` | 机器人状态栏 |
| `ModuleStatus.vue` | 模块状态徽章 |
| `CustomSelect.vue` | 自定义下拉框 |
| `ConfirmationDialog.vue` | 确认对话框 |
| `Versions.vue` | 版本信息显示 |
| `ViewportFrame.vue` | 视口框架 |

#### 📦 状态管理 (`store/`)

| Store 文件 | 职责 |
|-----------|------|
| `index.ts` | Store 导出入口 |
| `log.ts` | 日志存储（限 200 条） |
| `panels.ts` | 面板注册表（运行时位置跟踪） |
| `gpu-encoder.ts` | GPU 编码器状态 |
| `modules/dashboard.ts` | Dashboard 全局状态 |
| `modules/mqtt_data.ts` | MQTT 数据存储（400+ 数据点） |
| `modules/hud-templates.ts` | HUD 模板管理 |
| `modules/widget-styles.ts` | 组件样式定义 |
| `modules/message_service.ts` | 消息服务 |

#### 🔧 工具函数 (`utils/`)

| 文件 | 功能 |
|------|------|
| `mqtt_protocol.ts` | MQTT 协议类型和枚举定义 |

---

## 资源文件说明

### HUD 面板模板 (`resources/HUDPanel/`)

XML 格式的 HUD 面板配置：

```xml
<?xml version="1.0" encoding="UTF-8"?>
<HUDPanel id="unique-id">
  <title>面板标题</title>
  <description>面板描述</description>
  
  <position>
    <bottom>60px</bottom>
    <left>calc(50% - 90px)</left>
  </position>
  
  <size>
    <width>180px</width>
    <height>200px</height>
  </size>
  
  <options>
    <resizable>true</resizable>
    <hideTitleBar>true</hideTitleBar>
    <transparent>true</transparent>
    <defaultVisible>true</defaultVisible>
  </options>
  
  <content>
    <component>VehicleAttitude</component>
    <props>
      <size>130</size>
    </props>
  </content>
  
  <widgets>
    <widget id="..." styleId="data-bar-basic" mqttBinding="...">
      <props>...</props>
    </widget>
  </widgets>
</HUDPanel>
```

### 机器人配置 (`resources/RobotConfig.yaml`)

```yaml
# 车辆类型到自定义数据协议的映射
robotTypes:
  hero:
    customDataProto: 'resources/CustomByteBlockConfigs/hero.proto'
  infantry:
    customDataProto: 'resources/CustomByteBlockConfigs/infantry.proto'

# 机器人名称到 ID 的映射
robotMappings:
  '红方1号英雄': { type: 'hero', team: 'red', number: 1, id: 1 }
  '蓝方1号英雄': { type: 'hero', team: 'blue', number: 1, id: 101 }
```

---

## 构建产物

| 目录 | 说明 |
|------|------|
| `dist/` | Vite 构建输出（git ignored） |
| `out/` | Electron Builder 输出（git ignored） |
| `node_modules/.vite/` | Vite 缓存（可删除解决缓存问题） |

## 清理命令

```bash
# 清理所有构建产物
npm run clean

# 或手动删除（Linux/Mac）
rm -rf dist out .eslintcache

# Windows PowerShell
Remove-Item dist, out, .eslintcache -Force -Recurse
```

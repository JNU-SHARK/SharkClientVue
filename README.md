<div align="center">

<img src="resources/SHARK_pre.png" alt="SharkClient Logo" width="400"/>

# SharkClient

**基于 Electron + Vue 3 的 RoboMaster 比赛客户端**

[![Electron](https://img.shields.io/badge/Electron-38.7.1-blue.svg)](https://www.electronjs.org/)
[![Vue](https://img.shields.io/badge/Vue-3.5.21-green.svg)](https://vuejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9.2-blue.svg)](https://www.typescriptlang.org/)
[![Pinia](https://img.shields.io/badge/Pinia-3.0.4-yellow.svg)](https://pinia.vuejs.org/)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

集成 WebRTC 实时图传 + AI 目标检测 + 3D 战术地图 + 完整 HUD 系统的高性能桌面应用

[快速开始](#-快速开始) • [功能特性](#-功能特性) • [架构设计](#-架构设计) • [详细文档](#-详细文档)

</div>

---

## 📖 项目简介

SharkClient 是一个为 RoboMaster 机器人比赛设计的专业级自定义客户端应用，提供：

- 🎥 **实时视频流**: 基于 WebRTC 的低延迟图传，支持 UDP H.264/H.265/MJPEG 解码
- 🤖 **AI 目标检测**: 集成 YOLOv12 装甲板和车辆实时检测，支持 Named Pipe 高速通信
- 🗺️ **3D 战术地图**: Three.js 渲染的实时场地模型，集成 Rapier 物理引擎
- 🎮 **完整 HUD 系统**: 可拖拽面板、可配置组件、MQTT 数据绑定、绘图层
- 📡 **MQTT 协议集成**: 完整支持 RoboMaster 2026 Protobuf 协议 (V1.0.0)
- ⚙️ **机器人控制**: 远程补弹/补血、工程组装、哨兵/无人机控制

---

## ✨ 功能特性

### 核心功能

#### 🎬 Dashboard (主界面)

**视频源管理**
- 摄像头实时采集（WebRTC 本地回环）
- 本地视频文件播放
- UDP 图传解码（H.264/H.265/MJPEG，支持帧分片重组）
- GPU 加速编解码（NVIDIA NVENC/VAAPI）

**AI 目标检测**
- Python FastAPI + ONNX Runtime 后端
- 支持 TensorRT/CUDA/OPENVINO/DirectML/CPU 多后端
- Named Pipe 高性能通信（延迟 < 1ms）
- 车辆跟踪 HUD（十字准心 + 虚线连接 + 血量条）
- 跨组件服务器状态同步

**HUD 系统**
- 可拖拽、可缩放的 HUD 面板（XML 模板配置）
- 7+种可视化组件：数据条、环形图、数字、文本、状态指示器等
- MQTT 数据实时绑定（400+ 数据点）
- 单位和计算公式配置
- 绘图层：线条、矩形、圆形、文本、预设模板、组操作
- 自动保存到 XML 配置文件

**战场辅助**
- 自定义准星（CS2 风格参数，预设保存/加载）
- 枪口热量可视化
- 低血量屏幕渐晕效果
- 弹药购买菜单（本地 + 远程）
- 工程组装难度菜单
- 消息列表（Buff/惩罚提示 + 悬浮详情）

#### 🗺️ 3D 战术地图

- Three.js 渲染引擎
- Rapier 3D 物理引擎（车辆模拟）
- RMUC 2026 官方场地模型 (GLB)
- 实时机器人位置追踪（插值动画）
- 可配置边界墙和地形数据
- 相机控制（OrbitControls + 快捷键）

#### ⚙️ Settings (设置)

- 机器人型号选择（动态加载 YAML）
- 网络配置（MQTT 服务器、UDP 端口）
- Python 检测服务管理（手动启动/停止）
- 性能预设（低/中/高/超高）
- F11 全屏快捷键开关

#### 📡 通信系统

**MQTT**
- 内置 Aedes Broker（本地模式）
- 完整 Protobuf 协议解析
- 24 种消息类型支持
- 实时数据存储（Pinia Store）

**UDP 图传**
- 8 字节帧头协议
- 分片重组机制
- H.264/H.265 NAL 单元解析
- 关键帧检测

---

## 🚀 快速开始

### 环境要求

- **Node.js** >= 18.x
- **Python** >= 3.9（用于 AI 检测，可选）
- **操作系统**: Windows / macOS / Linux

### 安装步骤

```bash
# 1. 克隆仓库
git clone https://github.com/tearncolour/SharkClientVue.git
cd SharkClientVue

# 2. 安装依赖
npm install

# 3. 启动开发模式
npm run dev
```

### 构建打包

```bash
# 类型检查
npm run typecheck

# 代码格式化
npm run format && npm run lint

# 构建生产版本
npm run build:win    # Windows
npm run build:mac    # macOS
npm run build:linux  # Linux
```

---

## 🏗️ 架构设计

### 技术栈

| 层级 | 技术 | 用途 |
|------|------|------|
| **桌面框架** | Electron 38.7.1 | 跨平台桌面应用 |
| **前端框架** | Vue 3.5.21 | 响应式 UI |
| **构建工具** | electron-vite + Vite 7 | 快速构建和热重载 |
| **状态管理** | Pinia 3.0.4 | 全局状态管理 |
| **类型系统** | TypeScript 5.9.2 | 类型安全 |
| **3D 渲染** | Three.js 0.181 | 3D 地图渲染 |
| **物理引擎** | Rapier 3D 0.19 | 车辆物理模拟 |
| **通信协议** | MQTT 5.14 + Protobuf 7.5 | 数据通信 |
| **视频流** | simple-peer (WebRTC) | 实时视频 |
| **AI 后端** | Python FastAPI + ONNX | 目标检测 |

### 三层架构

```
┌─────────────────────────────────────────────────────────────┐
│                     渲染器进程 (Renderer)                      │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐    │
│  │Dashboard │  │ Settings │  │MapView3D │  │Telemetry │    │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘  └────┬─────┘    │
│       │             │             │             │           │
│  ┌────┴─────────────┴─────────────┴─────────────┴────┐     │
│  │              Pinia Store (状态管理)                │     │
│  │  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐ │     │
│  │  │dashboard│ │mqtt_data│ │hud-temps│ │ panels  │ │     │
│  │  └─────────┘ └─────────┘ └─────────┘ └─────────┘ │     │
│  └───────────────────────────────────────────────────┘     │
└─────────────────────────────┬───────────────────────────────┘
                              │ contextBridge (IPC)
┌─────────────────────────────┴───────────────────────────────┐
│                     预加载层 (Preload)                        │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  window.api.*  │  window.electron.*  │  secureRandom │   │
│  └─────────────────────────────────────────────────────┘   │
└─────────────────────────────┬───────────────────────────────┘
                              │ ipcMain.handle / ipcMain.on
┌─────────────────────────────┴───────────────────────────────┐
│                     主进程 (Main Process)                     │
│  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐           │
│  │ 窗口管理 │ │Python子 │ │MQTT服务 │ │UDP桥接  │           │
│  │         │ │ 进程    │ │         │ │         │           │
│  └─────────┘ └─────────┘ └─────────┘ └─────────┘           │
│  ┌─────────┐ ┌─────────┐ ┌─────────┐                       │
│  │Pipe桥接 │ │信令服务器│ │文件系统 │                       │
│  └─────────┘ └─────────┘ └─────────┘                       │
└─────────────────────────────────────────────────────────────┘
```

### 数据流向

#### MQTT 数据流
```
服务器 → MQTT Broker → mqtt-service.ts → Protobuf 解析 → 
IPC → mqtt_data Store → Vue 组件响应式更新
```

#### 视频检测流
```
摄像头/UDP → WebRTC → Canvas 帧捕获 → Base64 → 
Named Pipe → Python YOLO → 检测结果 → DetectionOverlay 绘制
```

#### HUD 配置流
```
resources/HUDPanel/*.xml → hud-templates Store → 
HudPanel 组件 → 用户编辑 → savePanelWidgets() → XML 持久化
```

---

## 📚 详细文档

### 📋 核心文档

| 文档 | 说明 |
|------|------|
| [架构设计说明](docs/ARCHITECTURE.md) | 完整技术栈、数据流、模块设计 |
| [项目结构说明](docs/PROJECT_STRUCTURE.md) | 目录结构、模块职责 |
| [用户使用手册](docs/USER_GUIDE.md) | 所有功能操作指南 |
| [配置文件说明](docs/CONFIG_REFERENCE.md) | 所有配置文件格式 |
| [快速开始](docs/QUICKSTART.md) | 5 分钟上手 |

### 🎮 HUD 系统文档

| 文档 | 说明 |
|------|------|
| [HUD 面板系统指南](docs/PANEL_WIDGET_SYSTEM_GUIDE.md) | 面板和组件系统 |
| [组件右键菜单](docs/WIDGET_CONTEXT_MENU_GUIDE.md) | 组件菜单功能 |
| [MQTT 数据绑定](docs/WIDGET_MQTT_CONFIG_GUIDE.md) | 数据绑定配置 |
| [放置组件指南](docs/PLACE_COMPONENT_GUIDE.md) | 组件放置操作 |

### 🎨 绘图层文档

| 文档 | 说明 |
|------|------|
| [绘图层组操作](docs/DRAWING_LAYER_GROUP_GUIDE.md) | 绘图组基础操作 |
| [绘图层 V2](docs/DRAWING_LAYER_GROUP_V2_GUIDE.md) | 高级绘图功能 |

### 🤖 AI 检测文档

| 文档 | 说明 |
|------|------|
| [检测集成](docs/DETECTION_INTEGRATION.md) | AI 目标检测配置 |
| [车辆血条设计](docs/VEHICLE_HEALTH_BAR_FINAL.md) | 血条 HUD 实现 |
| [血条布局重设计](docs/HEALTH_BAR_LAYOUT_REDESIGN.md) | 血条布局优化 |
| [多装甲板选择](docs/MULTI_ARMOR_SELECTION.md) | 装甲板选择逻辑 |
| [类别标签更新](docs/CLASS_LABEL_UPDATE.md) | 检测类别配置 |

### 🗺️ 3D 地图文档

| 文档 | 说明 |
|------|------|
| [3D 地图指南](docs/3D_VIEW_GUIDE.md) | 战术地图使用 |
| [3D 实现细节](docs/3D_VIEW_IMPLEMENTATION.md) | 技术实现 |
| [3D 模型设置](docs/3D_MODEL_SETUP.md) | 模型配置 |
| [变换控制器](docs/3D_TRANSFORM_CONTROLS.md) | 3D 控制器 |
| [车辆物理指南](docs/VEHICLE_PHYSICS_GUIDE.md) | 物理引擎配置 |
| [物理更新总结](docs/PHYSICS_UPDATE_SUMMARY.md) | 物理系统更新 |

### 📡 通信协议文档

| 文档 | 说明 |
|------|------|
| [MQTT 协议更新](docs/MQTT_PROTOCOL_UPDATE_GUIDE.md) | 协议更新指南 |
| [MQTT Store 迁移](docs/MQTT_STORE_MIGRATION_GUIDE.md) | 数据存储迁移 |
| [自定义数据指南](docs/CUSTOM_DATA_GUIDE.md) | 自定义数据配置 |
| [车辆配置使用](docs/VEHICLE_CONFIG_USAGE.md) | 车辆配置说明 |

### 🔧 开发文档

| 文档 | 说明 |
|------|------|
| [开发者指南](.github/copilot-instructions.md) | AI 代理开发规范 |
| [低血量效果](docs/LOW_HEALTH_VIGNETTE_GUIDE.md) | 屏幕效果实现 |
| [状态徽章指南](docs/STATUS_BADGE_GUIDE.md) | 状态徽章组件 |
| [GPU 崩溃修复](docs/GPU_CRASH_FIX.md) | GPU 问题解决 |
| [Python 清理测试](docs/TESTING_PYTHON_CLEANUP.md) | 测试和清理 |

---

## 🎮 快捷键

| 按键 | 功能 |
|------|------|
| `P` | 打开/关闭设置菜单 |
| `C` | 连接/断开视频流 |
| `D` | 开启/关闭目标检测 |
| `E` | 打开准星设置 |
| `K` | 工程组装菜单 |
| `F` | 确认工程组装 |
| `Ctrl+E` | 进入/退出 HUD 编辑模式 |
| `+` / `=` | 放大视频画面 |
| `-` | 缩小视频画面 |
| `Delete` | 重置缩放 / 删除选中元素 |
| `ESC` | 退出编辑模式 / 取消选择 |
| `F2` / `F3` | 开发者工具 |
| `F11` | 全屏切换（需在设置中启用） |

---

## 🛠️ 开发

### 常用命令

```bash
npm run dev          # 启动开发模式（热重载）
npm run typecheck    # TypeScript 类型检查
npm run lint         # ESLint 代码检查
npm run format       # Prettier 格式化
npm run clean        # 清理构建产物
```

### IPC API 开发流程

1. **主进程** (`src/main/index.ts`): 添加 `ipcMain.handle`
2. **预加载** (`src/preload/index.ts`): 暴露 API
3. **类型** (`src/preload/index.d.ts`): 更新接口定义
4. **渲染器**: 调用 `window.api.yourMethod()`

---

## 📄 开源协议

本项目采用 [MIT License](LICENSE) 开源协议。

---

## 🙏 致谢

- [Electron](https://www.electronjs.org/) - 跨平台桌面框架
- [Vue.js](https://vuejs.org/) - 渐进式前端框架
- [Three.js](https://threejs.org/) - 3D 渲染库
- [Rapier](https://rapier.rs/) - 物理引擎
- [FastAPI](https://fastapi.tiangolo.com/) - Python Web 框架
- [Ultralytics](https://github.com/ultralytics) - YOLO 模型

---

<div align="center">

**⭐ 如果这个项目对你有帮助，请给一个 Star！⭐**

Made with ❤️ for RoboMaster

</div>

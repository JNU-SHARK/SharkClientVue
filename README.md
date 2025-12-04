<div align="center">

<img src="resources/SHARK_pre.png" alt="SharkClient Logo" width="400"/>

**基于 Electron + Vue 3 的 RoboMaster 比赛客户端**

[![Electron](https://img.shields.io/badge/Electron-38.1.2-blue.svg)](https://www.electronjs.org/)
[![Vue](https://img.shields.io/badge/Vue-3.5.21-green.svg)](https://vuejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9.2-blue.svg)](https://www.typescriptlang.org/)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

集成 WebRTC 实时图传 + AI 目标检测 + HUD 界面的高性能桌面应用

[快速开始](#-快速开始) • [功能特性](#-功能特性) • [开发指南](#-开发指南) • [详细文档](#-详细文档)

</div>

---

## 📖 项目简介

SharkClient 是一个为 RoboMaster 机器人比赛设计的自定义客户端应用，提供：

- 🎥 **实时视频流**: 基于 WebRTC 的低延迟图传
- 🤖 **AI 目标检测**: 集成装甲板和车辆实时监测和血条绘制
- 🎮 **战术 HUD**: 准星、弹道辅助、状态显示
- ⚙️ **机器人控制**: IP 配置、串口通信、参数设置
- 📊 **数据遥测**: 实时数据监控和日志记录

---

## ✨ 功能特性

### 核心功能

#### 🎬 Dashboard (主界面)

- UDP与MQTT协议（支持本地broker）实现
- 视频文件路径浏览选择器
- 实时目标检测覆盖层
- 带颜色的模块状态徽章 (相机/检测/通信)
- 检测服务状态实时显示
- 自定义准星和瞄准辅助
- 准星预设保存/加载/删除
- 枪口热量可视化
- CAN负载计算器
- **新**: HUD 动态模拟开关（节省 CPU）
- **新**: 自定义 HUD 面板系统
  - XML 模板配置的动态面板加载
  - 面板的拖动、缩放、显示/隐藏
  - 右键菜单管理（重命名、删除、切换显示）
- **新**: 窗口内组件系统
  - 可视化组件（数据条、环形图、数字、文本、状态指示器）
  - 组件拖拽、调整尺寸、选中操作
  - 组件右键菜单（切换样式、重命名、MQTT 绑定、删除）
  - 动态/静态组件分类管理
  - **MQTT 数据实时绑定**（400+ 数据点）
  - **单位和计算公式配置**（仅数据条/环形图）
  - **自动保存到 XML 配置文件**
  - 网格吸附和精确放置（10px 网格）
- **新**: 绘图层功能
  - 自由绘制工具（线条、矩形、圆形、文本、橡皮擦）
  - 绘图预设模板加载（基础/动态/固定组件）
  - 图形组整体拖动和框选功能
  - 配置保存/加载系统
  - 键盘快捷键支持（ESC 取消选择、Delete 删除）

#### 🔍 AI 目标检测

- **服务器端**: Python FastAPI + ONNX Runtime (支持 TensorRT/CUDA/DirectML/CPU)
- **通信方式**:
  - HTTP REST API (兼容模式)
  - **新**: Named Pipe 高性能通信 (延迟 < 1ms)
- **客户端绘制**: Canvas 高性能渲染
- **智能颜色**: 自动红蓝队伍识别
- **实时性**: 30+ FPS 检测频率 (Named Pipe 模式)
- **新**: 车辆跟踪血条 HUD - 十字准心 + 虚线连接 + 血量指示条
- **新**: 车辆编号自动识别（依赖 ROI 内最高置信度装甲板）
- 跨组件状态同步 - Settings 启动服务器后 Dashboard 实时更新状态

#### ⚙️ Settings (设置)

- 机器人型号选择 (动态加载 YAML)
- 网络配置 (IP 地址)
- 串口设置
- **新**: 文件路径浏览选择器
- **新**: 手动控制后端服务器启动
- **新**: 实时服务器状态显示 (带脉冲动画)
- F11 全屏快捷键开关

#### 📡 Telemetry (遥测)

- 实时数据流监控
- 系统状态追踪

---

## 🚀 快速开始

### 环境要求

- **Node.js** >= 18.x
- **Python** >= 3.9 (用于目标检测)
- **操作系统**: Windows / macOS / Linux

### 安装步骤

#### 1️⃣ 克隆仓库

```bash
git clone https://github.com/tearncolour/SharkClientVue.git
cd SharkClientVue/shark_client_vue
```

#### 2️⃣ 安装依赖

```bash
npm install
```

#### 3️⃣ 启动开发模式

```bash
npm run dev
```

应用会自动：

- 启动 Electron 主窗口
- 启动 Vite 热重载服务器
- 如果配置了检测，启动 Python 后端

---

## 🎮 使用指南

### 快捷键

| 按键       | 功能                             |
| ---------- | -------------------------------- |
| `P`        | 打开/关闭设置菜单                |
| `C`        | 连接/断开视频流                  |
| `D`        | 开启/关闭目标检测                |
| `E`        | 打开准星设置                     |
| `Ctrl+E`   | 进入/退出 HUD 编辑模式           |
| `F11`      | 全屏切换 (需在设置中启用)        |
| `ESC`      | 退出 HUD 编辑模式 / 取消绘图选择 |
| `Delete`   | 删除选中的绘图元素或组           |

### HUD 自定义功能

#### 面板管理

- **创建面板**: 在空白区域右键 → "增加自定义模块"
- **重命名面板**: 在面板标题栏右键 → "重命名窗口"
- **显示/隐藏**: 空白右键 → "显示/隐藏窗口" → 选择面板
- **删除面板**: 在面板标题栏右键 → "删除此窗口"（系统内置窗口不可删除）

#### 窗口内组件

- **添加组件**: 在面板标题栏右键 → "增加模块组件" → 选择样式
- **拖动组件**: 在 HUD 编辑模式下拖动组件调整位置
- **调整尺寸**: 拖动组件右下角手柄调整大小
- **组件菜单**: 选中组件后右键
  - 修改样式（动态 ↔ 动态，静态 ↔ 静态）
  - 重命名显示名称
  - 绑定 MQTT 数据（仅动态组件）
    - 选择数据源（400+ MQTT 数据点）
    - 配置单位和公式（仅数据条/环形图）
  - 删除组件
- **组件类型**:
  - 动态组件: 数据条、环形图、数字展示、状态指示器（支持 MQTT 绑定）
  - 静态组件: 文本标签
- **MQTT 数据绑定**:
  - 支持游戏状态、机器人数据、全局单位状态等 400+ 数据点
  - 自动更新组件标签为中文名称
  - 实时数据刷新
- **单位和公式配置**（数据条/环形图）:
  - 显示单位：°C, m/s, %, 分 等
  - 计算公式：JavaScript 表达式（如 `value * 100`）
  - 数据流：MQTT → 公式 → 显示值 + 单位
- **自动保存**: 退出编辑模式时自动保存所有配置到 XML 文件

#### 绘图层功能

- **进入绘图模式**: 空白右键 → "进入绘图模式"
- **绘图工具**: 线条、矩形、圆形、文本、橡皮擦
- **放置预设**: 空白右键 → "放置组件" → 选择类别（基础/动态/固定）
- **组操作**:
  - 点击组内元素选中整个组（橙色高亮）
  - 拖动鼠标框选多个元素自动成组
  - 整体拖动组调整位置
  - `Delete` 键删除整个组
  - `ESC` 键取消选择
- **配置管理**: 保存/加载绘图配置

### 基本操作流程

1. **配置设置** (`P` 键)
   - 选择机器人型号
   - 设置 IP 地址和串口
   - **新**: 点击“浏览”按钮选择 Python 工程路径
   - **新**: 点击“启动服务器”手动启动检测服务
   - 启用 F11 快捷键 (可选)

2. **连接视频流** (`C` 键)
   - 首次运行会请求摄像头权限
   - **新**: 在设置中点击“浏览”选择本地视频文件

3. **启用检测** (`D` 键)
   - 确保服务器已启动 (查看状态徽章)
   - 实时绘制识别框

---

## 🔧 开发指南

### 项目结构

```
shark_client_vue/
├── src/
│   ├── main/           # Electron 主进程
│   │   ├── index.ts    # 窗口管理、Python 子进程、IPC
│   │   └── shm-bridge.ts # Named Pipe 通信桥接
│   ├── preload/        # 预加载脚本 (contextBridge)
│   │   ├── index.ts    # IPC API 暴露
│   │   └── index.d.ts  # TypeScript 类型声明
│   └── renderer/       # Vue 渲染进程
│       ├── src/
│       │   ├── views/          # 页面视图
│       │   │   ├── Dashboard.vue   # 主界面
│       │   │   ├── Settings.vue    # 设置页
│       │   │   ├── Telemetry.vue   # 遥测页
│       │   │   └── CanCalculator.vue # 弹道计算
│       │   ├── components/     # UI 组件
│       │   │   ├── DetectionOverlay.vue # 检测框绘制
│       │   │   ├── TitleBar.vue        # 自定义标题栏
│       │   │   ├── HudPanel.vue        # HUD 面板容器
│       │   │   ├── HudContextMenu.vue  # 右键菜单
│       │   │   ├── DrawingLayer.vue    # 绘图层
│       │   │   ├── PanelWidgetContainer.vue # 窗口内组件容器
│       │   │   ├── WidgetContextMenu.vue    # 组件右键菜单
│       │   │   ├── Shared/Styles/      # 可视化组件库
│       │   │   │   ├── DataBar.vue     # 数据条（支持单/双模式）
│       │   │   │   ├── DataRing.vue    # 环形图
│       │   │   │   ├── DataNumber.vue  # 数字展示
│       │   │   │   ├── DataText.vue    # 文本标签
│       │   │   │   ├── StatusIndicator.vue       # 单状态指示灯
│       │   │   │   └── MultiStatusIndicator.vue  # 多状态指示器
│       │   │   └── ...
│       │   └── store/          # 状态管理
│       │       └── modules/
│       │           ├── hud-templates.ts # HUD 模板管理
│       │           ├── widget-styles.ts # 组件样式定义
│       │           └── mqtt_data.ts     # MQTT 数据存储
│       └── index.html
├── resources/          # 应用资源
│   ├── RoboSelect.yaml # 机器人配置
│   ├── HUDPanel/       # HUD 面板 XML 模板
│   │   ├── VehicleAttitude.xml  # 车辆姿态
│   │   ├── ModuleStatus.xml     # 模块状态
│   │   └── RobotStatus.xml      # 本车状态
│   ├── CustomElement/  # 绘图层预设模板
│   │   ├── Basic/      # 基础组件
│   │   ├── Dynamic/    # 动态组件
│   │   └── Fix/        # 固定组件
│   └── splash.html     # 启动画面
├── config/
│   └── *.yaml          # 配置文件
└── package.json
```

### 技术栈

**前端**

- Vue 3 (Composition API)
- TypeScript
- Vite (构建工具)
- Canvas API (绘图)

**Electron**

- electron-vite (开发构建)
- electron-builder (打包)
- contextBridge (安全 IPC)

**后端 (SharkVisionLiteServer)**

- Python FastAPI + Uvicorn
- ONNX Runtime (支持 TensorRT/CUDA/DirectML)
- Ultralytics YOLO (模型训练)
- OpenCV + NumPy
- **新**: Named Pipe / Unix Socket 高性能通信

---

## 📦 构建与打包

### 开发模式

```bash
npm run dev
```

### 类型检查

```bash
npm run typecheck
```

### 代码格式化

```bash
npm run format
npm run lint
```

### 生产构建

```bash
# 构建所有平台
npm run build

# 仅构建不打包
npm run build:unpack

# 特定平台
npm run build:win    # Windows
npm run build:mac    # macOS
npm run build:linux  # Linux
```

生成的安装包位于 `dist/` 目录。

---

## 🤖 目标检测集成

SharkClient 支持集成 RM2025 视觉识别系统进行实时目标检测。

### 两种运行模式

#### 🧪 测试模式 (推荐新手)

无需模型文件，返回模拟检测结果：

```bash
# 安装最小依赖
pip install fastapi uvicorn[standard] pillow

# 自动使用 test_server.py
npm run dev
```

#### 🚀 完整模式 (生产环境)

使用真实 YOLOv12 模型：

```bash
# 安装完整依赖
cd /path/to/RM2025-Radar-Algorithm
pip install -r requirements.txt

# 修改 src/main/index.ts (第 67 行)
# 将 'server/test_server.py' 改为 'server/api_server.py'
```

**详细文档**:

- [快速开始 - QUICKSTART.md](./QUICKSTART.md)
- [完整集成指南 - DETECTION_INTEGRATION.md](./DETECTION_INTEGRATION.md)

---

## 📚 文档

| 文档                                                                      | 说明                       |
| ------------------------------------------------------------------------- | -------------------------- |
| [QUICKSTART.md](./docs/QUICKSTART.md)                                     | 快速上手目标检测功能       |
| [DETECTION_INTEGRATION.md](./docs/DETECTION_INTEGRATION.md)               | 完整的检测系统集成指南     |
| [STATUS_BADGE_GUIDE.md](./docs/STATUS_BADGE_GUIDE.md)                     | 全局状态徽章使用指南       |
| [PROJECT_STRUCTURE.md](./docs/PROJECT_STRUCTURE.md)                       | 项目结构详解               |
| [PANEL_WIDGET_SYSTEM_GUIDE.md](./docs/PANEL_WIDGET_SYSTEM_GUIDE.md)       | HUD 面板和组件系统指南     |
| [WIDGET_CONTEXT_MENU_GUIDE.md](./docs/WIDGET_CONTEXT_MENU_GUIDE.md)       | 组件右键菜单功能说明       |
| [WIDGET_MQTT_CONFIG_GUIDE.md](./docs/WIDGET_MQTT_CONFIG_GUIDE.md)         | **MQTT 数据绑定和配置指南** |
| [DRAWING_LAYER_GROUP_GUIDE.md](./docs/DRAWING_LAYER_GROUP_GUIDE.md)       | 绘图层组操作指南           |
| [.github/copilot-instructions.md](./.github/copilot-instructions.md)      | AI 代码助手开发规范        |

---

## 🛠️ 常见问题

<details>
<summary><b>Q: 视频流连接失败？</b></summary>

**A**: 检查以下几点：

1. 确认摄像头权限已授予
2. 检查 IP 地址配置是否正确
3. 查看浏览器控制台 (F12) 错误信息
4. 尝试使用本地视频文件测试
</details>

<details>
<summary><b>Q: 检测服务启动失败？</b></summary>

**A**:

1. 确认 Python 环境已安装依赖
2. 检查端口 8000 是否被占用:
   ```powershell
   Get-Process -Id (Get-NetTCPConnection -LocalPort 8000).OwningProcess
   ```
3. 查看 Electron 主进程日志
4. 尝试手动启动服务器测试:
   ```bash
   cd /path/to/RM2025-Radar-Algorithm
   python server/test_server.py
   ```
   </details>

<details>
<summary><b>Q: 检测框模糊不清晰？</b></summary>

**A**: 已修复！最新版本使用动态 Canvas 分辨率适配，支持高 DPI 显示器。确保更新到最新代码。

</details>

<details>
<summary><b>Q: 如何在 CPU 上运行检测？</b></summary>

**A**:

- **测试模式**: 默认 CPU 运行，无需配置
- **完整模式**: 需要 `.pt` 格式的 PyTorch 模型 (当前 `.engine` 文件仅支持 CUDA)

修改 `RM2025-Radar-Algorithm/config/params.yaml`:

```yaml
device: 'cpu'
car_detector:
  weights_path: 'weights/car_v1.5.pt' # 需要 PyTorch 格式
```

</details>

<details>
<summary><b>Q: 如何自定义 HUD 界面？</b></summary>

**A**: SharkClient 提供了完整的 HUD 自定义系统：

1. **面板管理**:
   - 右键空白区域 → "增加自定义模块"创建新面板
   - 右键面板标题栏可重命名、删除、隐藏
   - 系统内置 3 个面板（车辆姿态、模块状态、本车状态）不可删除

2. **窗口内组件**:
   - 右键面板标题栏 → "增加模块组件"添加可视化组件
   - 支持数据条、环形图、数字、文本等组件
   - 组件可拖动、重命名、绑定 MQTT 数据

3. **绘图层**:
   - 右键空白区域 → "进入绘图模式"
   - 使用绘图工具或加载预设模板
   - 支持组选择和整体拖动

详见 [HUD 面板系统指南](./docs/PANEL_WIDGET_SYSTEM_GUIDE.md)

</details>

<details>
<summary><b>Q: 如何使用绘图层预设？</b></summary>

**A**: 绘图层预设可以快速加载常用图形组合：

1. 进入绘图模式（右键 → "进入绘图模式"）
2. 右键空白区域 → "放置组件"
3. 选择类别（基础/动态/固定）和具体模板
4. 模板加载后自动成组（橙色高亮）
5. 点击拖动整个组调整位置
6. 使用框选功能组合多个图形

详见 [绘图层组操作指南](./docs/DRAWING_LAYER_GROUP_GUIDE.md)

</details>

<details>
<summary><b>Q: 如何配置组件的 MQTT 数据绑定？</b></summary>

**A**: SharkClient 提供了完整的 MQTT 数据绑定系统：

1. **绑定数据源**:
   - 进入 HUD 编辑模式（`Ctrl+E`）
   - 右键动态组件（数据条、环形图、数字、状态指示器）
   - 选择"绑定 MQTT 数据" → "选择数据源"
   - 从 400+ 数据点中选择（游戏状态、机器人数据等）
   - 组件标签自动更新为中文名称

2. **配置单位和公式**（仅数据条/环形图）:
   - 右键组件 → "绑定 MQTT 数据" → "配置单位和公式"
   - 设置显示单位（如 °C, m/s, %）
   - 设置计算公式（如 `value * 100` 转百分比）
   - 数据处理流程：MQTT → 公式 → 显示值 + 单位

3. **自动保存**:
   - 退出编辑模式（`Ctrl+E`）时自动保存所有配置
   - 配置保存到 `resources/HUDPanel/*.xml` 文件
   - 下次启动自动加载

详见 [MQTT 数据绑定配置指南](./docs/WIDGET_MQTT_CONFIG_GUIDE.md)

</details>

<details>
<summary><b>Q: 组件尺寸如何调整？</b></summary>

**A**:

1. 进入 HUD 编辑模式（`Ctrl+E`）
2. 点击选中组件（蓝色边框高亮）
3. 拖动右下角的调整手柄
4. 支持网格吸附（10px 自动对齐）
5. 最小尺寸：50×30px
6. 退出编辑模式自动保存

</details>

<details>
<summary><b>Q: MQTT 数据不更新怎么办？</b></summary>

**A**:

1. 检查 MQTT 连接状态（顶部状态栏）
2. 确认数据绑定路径正确
3. 在控制台（F12）查看错误信息
4. 尝试重新绑定数据源
5. 检查 MQTT broker 是否运行
6. 重启应用重新加载配置

</details>

---

## 📚 详细文档

- **[快速开始指南](docs/QUICKSTART.md)** - 5 分钟快速上手
- **[检测集成文档](docs/DETECTION_INTEGRATION.md)** - AI 目标检测配置详解
- **[开发者指南](.github/copilot-instructions.md)** - AI 代理开发规范

---

## 🤝 贡献指南

欢迎提交 Issue 和 Pull Request！

### 开发流程

1. Fork 本仓库
2. 创建特性分支 (`git checkout -b feature/AmazingFeature`)
3. 提交改动 (`git commit -m 'Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 开启 Pull Request

### 代码规范

- 遵循 ESLint 配置
- 使用 Prettier 格式化代码
- TypeScript 严格模式
- 提交前运行 `npm run typecheck`

---

## 📄 开源协议

本项目采用 [MIT License](LICENSE) 开源协议。

---

## 🙏 致谢

- [Electron](https://www.electronjs.org/) - 跨平台桌面应用框架
- [Vue.js](https://vuejs.org/) - 渐进式 JavaScript 框架
- [simple-peer](https://github.com/feross/simple-peer) - WebRTC 封装库
- [Ultralytics](https://github.com/ultralytics/ultralytics) - 目标检测模型
- [FastAPI](https://fastapi.tiangolo.com/) - 现代 Python Web 框架

---

## 📧 联系方式

- **作者**: tearncolour
- **仓库**: [https://github.com/tearncolour/SharkClientVue](https://github.com/tearncolour/SharkClientVue)
- **Issues**: [提交问题](https://github.com/tearncolour/SharkClientVue/issues)

---

<div align="center">

**⭐ 如果这个项目对你有帮助，请给一个 Star！⭐**

Made with ❤️ for RoboMaster

</div>

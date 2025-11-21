## 概述

这是一个使用 Electron、Vue 3 和 TypeScript 构建的 Robomaster 机器人比赛自定义客户端。它具有一个多视图界面，并通过 `contextBridge` 实现安全的进程间通信。

## 关键技术

- **框架**: Electron (使用 `electron-vite`), Vue 3
- **语言**: TypeScript
- **构建/打包**: `electron-builder`

## 项目结构

代码库分为三个主要部分，对应于 Electron 的进程模型：

1.  **`src/main`**: Electron 主进程
    - 处理窗口管理、系统集成和所有需要 Node.js 访问权限的后端逻辑（例如，与机器人硬件的通信）。
    ````instructions
    ## 概要（给 AI 代码代理）

    这是一个基于 Electron + Vue 3 + TypeScript 的桌面客户端，代码分为三层：`main`（Node/Electron 主进程）、`preload`（contextBridge）和 `renderer`（Vue 前端）。修改时请保持进程边界清晰：所有需要 Node API 的逻辑应在 `src/main`，UI/视图逻辑应在 `src/renderer`，并通过 `src/preload/index.ts` 暴露的安全 IPC 接口交互。

    **快速入口示例**
    - **主进程**: `src/main/index.ts`
    - **预加载/IPC 声明**: `src/preload/index.ts` 和 `src/preload/index.d.ts`（查看 `window.electron.*` 的类型）
    - **渲染器入口**: `src/renderer/src/main.ts`，根组件 `src/renderer/src/App.vue`，视图在 `src/renderer/src/views/`

    **开发/构建常用命令（PowerShell）**
    ## 项目速览
    - Electron + Vue 3 + TypeScript 构建的 Robomaster 客户端，代码分层：`src/main`（主进程）、`src/preload`（安全桥接）、`src/renderer`（Vue 前端）。
    - 主进程入口 `src/main/index.ts` 负责窗口、设置存储（`settings.json`）、机器人类型加载（`resources/RoboSelect.yaml`）。渲染器入口 `src/renderer/src/main.ts` 挂载各视图。
    - 预加载层 (`src/preload/index.ts`) 暴露 `window.api`、`window.secureRandom` 等 IPC API；新增方法必须同步更新 `src/preload/index.d.ts`。

    ## 代码结构与约定
    - 视图位于 `src/renderer/src/views/`（例如 `Dashboard.vue`、`Telemetry.vue`、`Settings.vue`），组件在 `src/renderer/src/components/`，轻量全局状态存于 `src/renderer/src/store/`。
    - `Dashboard.vue` 使用 `simple-peer` 创建本地双 peer，默认 `iceServers: []` 以便离线运行；如需外网通讯请显式传入 STUN/TURN。
    - 任何需要 Node 能力的逻辑都应放在主进程，通过 `contextBridge` 暴露；渲染器禁止直接 `require('fs')` / `import crypto`。
    - console 输出被重定向至 `store/log.ts`，确保新增日志格式化友好，避免大量冗余文本。

    ## IPC 模式
    - 渲染器仅可调用 `window.api.*`：包含机器人指令、窗口控制、边界框存取、重载、F11 快捷键开关等；监听函数需返回清理闭包。
    - 主进程通过 `ipcMain.handle` 返回 Promise 结果，事件广播使用 `webContents.send`，注意多窗口场景下的目标选择。
    - 引入新 IPC 前，确认数据可序列化且不会泄露 Node 对象；必要时在 `preload` 侧做数据裁剪。

    ## 构建与检查
    - 安装依赖：`npm install`
    - 开发模式：`npm run dev`（Electron + Vite 热重载）。如遇 Vite 缓存问题，删除 `node_modules/.vite` 后重启。
    - 类型检查：`npm run typecheck`（分别覆盖主进程与渲染器）。
    - 代码规范：`npm run lint`；格式化使用 `npm run format`。
    - 打包：`npm run build` 产出 `out/`，根据平台使用 `npm run build:win|mac|linux`。

    ## 其它注意事项
    - 修改设置存储逻辑时复用 `readSettings` / `writeSettings`，并确保默认值与 UI 同步。
    - 机器人型号配置来自 `resources/RoboSelect.yaml`，通过 `window.api.getRobotTypes()` 供前端加载。
    - WebRTC 相关安全随机数需调用 `window.secureRandom.getRandomValues` 或 `window.api.getRandomBytes`，不要直接依赖浏览器 `crypto`。
    - Electron DevTools 中的 `Autofill.*` 报错属已知噪声，可忽略。

    请根据以上约定规划改动，保持进程隔离与类型声明同步，能显著降低调试成本。 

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
    - 安装依赖：`npm install`
    - 开发并热重载：`npm run dev`
    - 打包（平台脚本在 `package.json`）：`npm run build:win` / `npm run build:mac` / `npm run build:linux`
    - 在 Windows 上做 Linux 打包：在 WSL2 中复制仓库到 `~/`，重新 `npm install`，再运行 `npm run build:linux`（避免在 `/mnt` 下构建）

    **代码/架构规则（可被 AI 自动遵循）**
    - 通过 `contextBridge` 暴露 API：不要直接在渲染器中使用 Node 模块；使用 `window.electron.ipcRenderer` 中的函数。
    - IPC 模式：渲染器调用预加载导出的函数 -> 由主进程实现具体逻辑 -> 主进程可用 `webContents.send()` 推送事件回渲染器。
    - 状态管理：仓库使用本地简单 store（`src/renderer/src/store/*`），未引入 Pinia/Vuex；如果添加全局 state，优先保持轻量并放在该目录。

    **常见修改建议（AI 友好）**
    - 小而专注的补丁：优先更新最少文件并保持样式一致，使用 `apply_patch` 来提交变更。
    - 遵循现有 TypeScript 配置：如果需要新增类型，请更新或扩展 `src/preload/index.d.ts`。
    - UI 变更只改 `src/renderer/src`。若需要访问系统资源（串口、文件、子进程），在 `src/main` 中添加接口并在 `preload` 中暴露对应方法。

    **关键配置文件 & 位置（快速定位）**
    - Vite/Electron 集成：`electron.vite.config.ts`
    - 打包配置：`electron-builder.yml`
    - TypeScript 配置：`tsconfig.json` / `tsconfig.node.json` / `tsconfig.web.json`

    如果你需要我将这些规则转为可执行的自动化检查（例如 ESLint 规则或代码生成脚本），告诉我优先级和希望覆盖的规则。我将按需生成更具体的代码示例或补丁。
    ````
  - `npm run build:linux` (Linux)

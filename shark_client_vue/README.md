# Robomaster 自定义客户端 (Vue + Electron)

这是一个使用 Electron、Vue 3 和 TypeScript 构建的 Robomaster 机器人比赛自定义客户端。

## 功能

- **多视图界面**: 通过一个 macOS 风格的 Dock 导航栏在五个主要视图之间切换：
  - **Dashboard**: 系统概览和机器人状态。
  - **Telemetry**: 实时显示机器人的遥测数据（如电量、位置）。
  - **Controls**: 提供手动远程控制界面。
  - **Strategy**: 编辑和下发自定义策略脚本。
  - **Settings**: 配置客户端和连接参数。
- **安全通信**: 使用 Electron 的 `contextBridge` 来确保渲染器进程和主进程之间的安全通信。
- **技术栈**:
  - [Electron](https://www.electronjs.org/)
  - [Vue 3](https://vuejs.org/)
  - [TypeScript](https://www.typescriptlang.org/)
  - [Vite](https://vitejs.dev/) (通过 [electron-vite](https://electron-vite.org/))

## 开发设置

### 安装依赖

```bash
npm install
```

### 本地开发

启动应用程序进行开发，支持热重载。

```bash
npm run dev
```

### 构建应用

为你的平台构建可执行文件。

```bash
# Windows
npm run build:win

# macOS
npm run build:mac

# Linux
npm run build:linux
```

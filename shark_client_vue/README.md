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

---

## 使用 WSL2 进行 Linux 构建 (推荐)

在 Windows 上为 Linux 打包最稳定、最高效的方法是使用 WSL2 (Windows Subsystem for Linux)。

### 1. WSL2 环境准备

在你的 WSL2 发行版（如 Ubuntu）中，执行以下命令安装必要的依赖：

```bash
# 更新包列表
sudo apt-get update

# 安装 Node.js (推荐使用 nvm 进行版本管理)
# 如果没有 nvm，先安装：
# curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.1/install.sh | bash
# source ~/.bashrc
# nvm install --lts
# nvm use --lts

# 安装 electron-builder 所需的 Linux 依赖
sudo apt-get install --no-install-recommends -y libopenjp2-7 libgbm-dev libnss3-dev libasound2-dev libatk1.0-dev libatk-bridge2.0-dev libcups2-dev libdbus-1-dev libgdk-pixbuf2.0-dev libgtk-3-dev libxtst-dev
```

### 2. 将项目复制到 WSL2 文件系统 (关键步骤)

为了获得最佳性能并避免 `Bus error` 等文件系统兼容性问题，**必须**将项目从 Windows 磁盘 (`/mnt/...`) 复制到 WSL2 的主目录中进行操作。

```bash
# 在 WSL2 终端中，首先确保你在主目录 (~)
cd ~

# 将项目从 Windows 复制到 WSL2 的主目录
# 注意：这会创建一个名为 shark_client_vue 的新文件夹
cp -r /mnt/e/desktop/SharkClientVue/shark_client_vue ./

# 进入新的项目目录
cd ./shark_client_vue
```

### 3. 安装项目依赖

在**新的项目目录**中 (`~/shark_client_vue`)，重新安装 npm 依赖，以确保安装了适用于 Linux 的二进制文件：

```bash
# 最好先删除旧的 node_modules (如果存在)
rm -rf node_modules
npm install
```

### 4. 构建 Linux 版本

现在，你可以直接运行 Linux 构建命令：

```bash
npm run build:linux
```

构建完成后，你会在 `dist` 文件夹下找到 `.deb` 和 `.AppImage` 等格式的 Linux 安装包。

### 5. 网络问题排查 (WSL2)

如果你在构建过程中遇到与“代理”或网络连接相关的错误，例如 `NAT 模式下的 WSL 不支持 localhost 代理`，这通常意味着你的 Windows 主机正在运行一个网络代理，而 WSL2 无法访问它。

**解决方案 A: 暂时关闭代理** 在进行 WSL2 构建时，暂时完全关闭你在 Windows 上运行的所有网络代理和加速工具。

**解决方案 B: 为 WSL2 配置代理** 如果你必须通过代理才能访问网络，你需要在 WSL2 终端中手动设置代理。请参考相关教程，为 `http_proxy` 和 `https-proxy` 环境变量配置你 Windows 主机的 IP 地址和代理端口。

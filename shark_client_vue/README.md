# shark_client_vue

An Electron application with Vue and TypeScript

## Recommended IDE Setup

- [VSCode](https://code.visualstudio.com/) + [ESLint](https://marketplace.visualstudio.com/items?itemName=dbaeumer.vscode-eslint) + [Prettier](https://marketplace.visualstudio.com/items?itemName=esbenp.prettier-vscode) + [Volar](https://marketplace.visualstudio.com/items?itemName=Vue.volar)

## Project Setup

### Install

```bash
$ npm install
```

### Development

```bash
$ npm run dev
```

### Build

```bash
# For windows
$ npm run build:win

# For macOS
$ npm run build:mac

# For Linux
$ npm run build:linux
```

## 工程分析摘要

- 技术栈：Electron + Vue 3 + TypeScript，使用 electron-vite 开发与构建，electron-builder 打包。
- 主要入口：
  - 主进程： src/main/index.ts
  - Preload： src/preload/index.ts（通过 @electron-toolkit/preload 的 electronAPI 暴露）
  - 渲染器： src/renderer/src/main.ts，页面入口为 src/renderer/index.html
- 推荐快速检查命令：
  - npm install
  - npm run dev
  - npm run build
  - npm run lint
  - npm run typecheck
- 优先改进建议：
  1. 强化类型：为 window.api 定义具体接口，提升 renderer 的类型检查覆盖。  
  2. 明确安全配置：在 BrowserWindow 的 webPreferences 中显式设置 contextIsolation: true 与 nodeIntegration: false。  
  3. 在 CI 中添加 lint 与 typecheck 步骤以防止类型/代码风格回退。
- 其他注意事项：
  - index.html 已设置了基本 CSP，打包配置位于 electron-builder.yml，可根据发布流程调整 auto-updates 配置。

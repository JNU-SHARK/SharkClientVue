# Python 后台服务进程清理测试指南

## 问题描述

应用退出后，Python 后台服务器进程（test_server.py）未正确终止，导致端口占用和资源泄漏。

## 修复方案

实现了多层次的进程清理机制：

### 1. 同步进程终止

- 使用 `spawnSync` 替代 `spawn` 执行 `taskkill` 命令
- 确保进程树完全终止后才继续执行
- Windows: `taskkill /pid <PID> /T /F`（/T 终止子进程树，/F 强制）

### 2. 端口清理

- 通过 `netstat -ano` 检测端口 8000 占用情况
- 自动终止任何占用该端口的进程
- 防止端口泄漏导致后续启动失败

### 3. 多退出点覆盖

在以下所有场景触发清理：

- `mainWindow.on('closed')`: 窗口关闭时
- `app.on('window-all-closed')`: 所有窗口关闭时
- `app.on('before-quit')`: 应用退出前
- `app.on('will-quit')`: 应用即将退出时

## 测试步骤

### 准备工作

1. 确保已安装 Python 和所需依赖
2. 打开 PowerShell 或命令提示符

### 测试流程

#### 测试 1: 正常启动和退出

```powershell
# 1. 启动应用
npm run dev

# 2. 等待应用完全加载（观察控制台输出 Python PID）
# 应看到类似输出：
# [Main] Python 服务器已启动 (PID: 12345)

# 3. 记录 Python 进程 PID
# 打开新的 PowerShell 窗口，检查进程
Get-Process python | Where-Object { $_.Id -eq 12345 }

# 4. 通过标题栏 X 按钮关闭应用
# 观察控制台输出应包含：
# [Main] 主窗口关闭，清理 Python 服务
# [Main] 停止 Python 检测服务器...
# [Main] taskkill 执行成功, PID: 12345

# 5. 验证进程已终止
Get-Process python -ErrorAction SilentlyContinue | Where-Object { $_.Id -eq 12345 }
# 应返回空（进程已不存在）

# 6. 验证端口已释放
netstat -ano | findstr :8000
# 应返回空（端口未被占用）
```

#### 测试 2: 多窗口场景（如果支持）

```powershell
# 1. 启动应用
npm run dev

# 2. 关闭所有窗口
# 观察应触发 window-all-closed 事件

# 3. 验证清理
Get-Process python -ErrorAction SilentlyContinue
netstat -ano | findstr :8000
```

#### 测试 3: 强制退出场景

```powershell
# 1. 启动应用
npm run dev

# 2. 通过任务管理器或命令行强制终止 Electron 主进程
# （这会测试 before-quit 和 will-quit 处理器）

# 3. 验证清理
# 注意：强制终止可能跳过某些清理钩子
Get-Process python -ErrorAction SilentlyContinue
netstat -ano | findstr :8000
```

### 预期结果

✅ **成功标准**：

- 应用退出后，所有 `python.exe` 进程均已终止
- 端口 8000 未被占用
- 无孤儿进程残留在任务管理器中

❌ **失败表现**：

- `Get-Process python` 仍能找到相关进程
- `netstat -ano | findstr :8000` 显示端口仍被占用
- 再次启动应用时报错："地址已在使用"

## 调试命令

### 查找所有 Python 进程

```powershell
Get-Process python
```

### 查找端口占用

```powershell
netstat -ano | findstr :8000
```

### 手动终止进程

```powershell
# 按 PID 终止
taskkill /pid <PID> /T /F

# 按名称终止所有 Python 进程（慎用！）
taskkill /im python.exe /F
```

### 检查进程树

```powershell
# 需要 PSTree 或类似工具
Get-Process | Where-Object { $_.ProcessName -eq 'python' } | Format-List *
```

## 常见问题

### Q: 为什么需要 `/T` 参数？

A: Python 进程可能通过 `shell: true` 启动，创建了 cmd.exe 或 powershell.exe 包装器。`/T` 确保终止整个进程树。

### Q: 为什么多个退出点都调用清理？

A: 不同退出路径可能跳过某些钩子（例如崩溃、强制终止）。多重保险确保至少一个点会执行清理。

### Q: `spawnSync` 和 `spawn` 的区别？

A: `spawnSync` 是同步执行，会阻塞直到命令完成。`spawn` 是异步的，可能在进程终止前应用已退出。

### Q: 如果测试失败怎么办？

A:

1. 检查控制台日志，确认清理函数被调用
2. 验证 `pythonProcess.pid` 不为 undefined
3. 手动执行 `taskkill` 命令测试权限
4. 检查 Python 脚本是否忽略了 SIGTERM 信号

## 代码位置

- 清理逻辑: `src/main/index.ts` 第 113-191 行 (`stopPythonServer`)
- 窗口关闭钩子: 第 351-356 行
- 应用退出钩子: 第 448-468 行

## 相关文档

- [项目结构](./PROJECT_STRUCTURE.md)
- [AI 开发指南](../.github/copilot-instructions.md)

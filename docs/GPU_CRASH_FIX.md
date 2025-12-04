# GPU 崩溃问题修复指南

## 问题描述

程序启动后出现以下错误并自动退出：

```
[27620:1130/005000.051:ERROR:gpu\ipc\client\command_buffer_proxy_impl.cc(327)] GPU state invalid after WaitForGetOffsetInRange.
```

这是一个 Electron/Chromium 的 GPU 进程崩溃问题，通常发生在：

- GPU 驱动不兼容
- 硬件加速配置问题
- GPU 命令缓冲区溢出
- Windows 显卡驱动问题

## 已实施的修复方案

### 1. 添加 GPU 命令行参数（主修复）

在 `src/main/index.ts` 中，在 `app.ready` 之前添加了以下命令行参数：

```typescript
// GPU 崩溃修复: 添加命令行参数
app.commandLine.appendSwitch('disable-gpu-sandbox')
app.commandLine.appendSwitch('disable-software-rasterizer')
app.commandLine.appendSwitch('disable-gpu-driver-bug-workarounds')
app.commandLine.appendSwitch('ignore-gpu-blocklist')
```

**参数说明**：

- `disable-gpu-sandbox`: 禁用 GPU 进程沙箱，减少进程间通信问题
- `disable-software-rasterizer`: 禁用软件光栅化，强制使用硬件加速
- `disable-gpu-driver-bug-workarounds`: 禁用 GPU 驱动错误变通方案
- `ignore-gpu-blocklist`: 忽略 GPU 黑名单，允许使用所有 GPU

### 2. 窗口 WebPreferences 优化

在 `createWindow()` 函数中添加了 GPU 相关配置：

```typescript
webPreferences: {
  // ... 其他配置
  offscreen: false,
  enableWebSQL: false,
  webgl: true
}
```

## 备用方案（性能降级）

如果上述修复仍然无效，可以完全禁用硬件加速（会降低性能）：

在 `src/main/index.ts` 顶部添加：

```typescript
app.disableHardwareAcceleration()
```

**注意**：这会显著影响 3D 渲染和视频性能，仅在其他方案都失败时使用。

## 相关问题排查

### 检查 GPU 信息

1. 运行应用后，按 `Ctrl+Shift+I` 打开开发者工具
2. 在控制台输入：`chrome://gpu`（需要在地址栏）
3. 查看 GPU 状态和功能列表

### 更新显卡驱动

建议更新到最新的显卡驱动程序：

- **NVIDIA**: [官方驱动下载](https://www.nvidia.com/Download/index.aspx)
- **AMD**: [官方驱动下载](https://www.amd.com/zh-hans/support)
- **Intel**: [官方驱动下载](https://www.intel.com/content/www/us/en/download-center/home.html)

### 常见环境问题

1. **Windows 远程桌面**: 远程桌面会限制 GPU 访问
   - 解决：使用物理显示器或设置虚拟显示器

2. **虚拟机环境**: VM 可能不支持完整的 GPU 加速
   - 解决：在虚拟机设置中启用 3D 加速

3. **多 GPU 系统**: 集成显卡和独立显卡切换问题
   - 解决：在 Windows 设置中为应用指定高性能 GPU

## 验证修复

修复后，应用启动时应该：

1. 不再出现 GPU 错误
2. 能够正常显示 3D 场景
3. WebGL 功能正常工作

在开发者工具控制台中不应该再看到 GPU 相关错误。

## 性能监控

如果需要监控 GPU 使用情况：

1. 在 Dashboard 中查看 FPS 数值
2. 使用任务管理器查看 GPU 占用
3. 开发者工具 > Performance 标签分析渲染性能

## 相关链接

- [Electron GPU Issues](https://github.com/electron/electron/issues?q=is%3Aissue+gpu)
- [Chromium GPU Blacklist](https://chromium.googlesource.com/chromium/src/+/master/gpu/config/software_rendering_list.json)
- [WebGL Troubleshooting](https://webglfundamentals.org/webgl/lessons/webgl-tips.html)

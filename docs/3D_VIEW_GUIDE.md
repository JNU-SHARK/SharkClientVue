# 3D 视图使用指南

## 功能概述

SharkClient 现已集成 **3D 赛场地图视图**，使用 Three.js 渲染 RoboMaster 2026 比赛场地的 3D 模型。

## 准备工作

### 1. 模型文件放置

将 3D 模型文件放置到以下目录：

```
resources/models/map/
├── rmuc2026.glb    # glTF 二进制格式模型文件
└── data.bin        # 模型几何数据（如果模型是 .glf + .bin 格式）
```

**注意**：

- 如果您的模型是 `.glb` 格式（单文件），只需要 `rmuc2026.glb`
- 如果是 `.gltf` + `.bin` 格式（多文件），需要同时放置 `.gltf` 和 `.bin` 文件
- 当前代码配置为加载 `.glb` 格式，如需使用 `.gltf` 格式，请修改 `MapView3D.vue` 中的 `modelPath`

### 2. 访问 3D 视图

1. 启动应用：`npm run dev`
2. 在底部 Dock 栏将鼠标悬停显示导航按钮
3. 点击 **"🗺️ 3D视图"** 图标进入 3D 视图页面

## 功能特性

### 相机控制

- **左键拖拽**：旋转视角
- **右键拖拽**：平移视图
- **鼠标滚轮**：缩放视图
- **旋转速度**：通过右侧控制面板调节（0 - 2.0）
- **缩放速度**：通过右侧控制面板调节（0.5 - 3.0）
- **重置相机**：点击"重置相机"按钮恢复默认视角

### 场景设置

- **显示网格**：显示/隐藏地面参考网格（30x30 单位）
- **显示坐标轴**：显示/隐藏 XYZ 坐标轴（红=X，绿=Y，蓝=Z）
- **自动旋转**：启用后相机将自动围绕场景旋转（速度 2.0）

### 状态信息

- **加载状态**：显示模型加载进度
  - 🟡 未加载
  - 🔵 加载中（含百分比）
  - 🟢 已加载
  - 🔴 加载失败
- **FPS 计数器**：实时显示渲染帧率

### 光照系统

- **环境光**：全局照明（强度 0.6）
- **主光源**：模拟太阳光的方向光（强度 0.8，带阴影）
- **补光**：蓝色方向光（强度 0.3）
- **氛围点光源**：
  - 红色点光源（位置：-8, 2, -8）
  - 蓝色点光源（位置：8, 2, 8）

## 技术细节

### 渲染配置

```typescript
- 视场角（FOV）: 60°
- 近裁剪面: 0.1 单位
- 远裁剪面: 1000 单位
- 抗锯齿: 已启用
- 阴影映射: PCFSoftShadowMap
- 色调映射: ACESFilmicToneMapping
```

### 默认相机位置

```typescript
位置: (15, 12, 15)
目标: (0, 0, 0)
```

### 轨道控制器约束

```typescript
最小距离: 5 单位
最大距离: 50 单位
最大俯仰角: 90° (水平)
```

## 故障排除

### 模型无法加载

**症状**：显示"加载失败"错误提示框

**可能原因**：

1. 模型文件不存在于 `resources/models/map/` 目录
2. 文件名不匹配（期望 `rmuc2026.glb` 或 `rmuc2026.gltf`）
3. 文件格式损坏

**解决方案**：

1. 检查文件路径是否正确
2. 确认文件名拼写和扩展名
3. 点击"重试"按钮重新加载
4. 检查浏览器控制台的详细错误信息

### 性能问题（低帧率）

**症状**：FPS 计数器显示低于 30

**可能原因**：

1. 模型多边形数过高
2. 阴影映射分辨率过高（当前 2048x2048）
3. 显卡性能不足

**解决方案**：

1. 优化 3D 模型（减少多边形数）
2. 降低阴影贴图分辨率（修改 `shadowMapSize`）
3. 关闭阴影渲染（设置 `renderer.shadowMap.enabled = false`）
4. 降低设备像素比（修改 `setPixelRatio`）

### 视图旋转异常

**症状**：相机旋转到地面以下

**原因**：轨道控制器的 `maxPolarAngle` 配置

**解决方案**：已限制为 `Math.PI / 2`（90°），防止相机翻转到地面以下

## 自定义开发

### 修改模型路径

编辑 `src/renderer/src/views/MapView3D.vue`：

```typescript
// 第 320 行附近
const modelPath = 'resources://models/map/rmuc2026.glb' // 修改为你的路径
```

### 调整光照

编辑 `addLights()` 函数（第 235 行附近）：

```typescript
// 修改环境光强度
const ambientLight = new THREE.AmbientLight(0xffffff, 0.6) // 第二参数

// 修改主光源强度
const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8) // 第二参数
```

### 自定义相机初始位置

编辑 `initScene()` 函数（第 225 行附近）：

```typescript
camera.position.set(15, 12, 15) // 修改 X, Y, Z 坐标
camera.lookAt(0, 0, 0) // 修改注视点
```

### 添加自定义 UI 控件

在 `<template>` 中的 `.control-panel` 区域添加新的控件：

```vue
<div class="control-item">
  <label>你的设置</label>
  <input v-model="yourValue" type="range" class="slider" />
</div>
```

## 未来增强

计划中的功能：

- [ ] 机器人实时位置标记
- [ ] 障碍物碰撞检测可视化
- [ ] 路径规划轨迹渲染
- [ ] 多视角预设（俯视、侧视、等距）
- [ ] 截图/录制功能
- [ ] AR 标注工具

## 相关文件

- **组件**: `src/renderer/src/views/MapView3D.vue`
- **导航集成**: `src/renderer/src/App.vue`
- **模型目录**: `resources/models/map/`
- **依赖**: `three`, `@types/three`

## 技术支持

遇到问题？

1. 查看浏览器开发者工具控制台（F12）
2. 检查 `[MapView3D]` 前缀的日志信息
3. 参考 Three.js 官方文档：https://threejs.org/docs/

# 3D 模型文件准备说明

## 快速开始

### 方式一：使用测试模型（推荐用于开发测试）

如果您没有 RoboMaster 2026 的实际 glTF 模型，可以使用任何 `.glb` 或 `.gltf` 文件进行测试：

1. **下载测试模型**（可选来源）：
   - Sketchfab：https://sketchfab.com/feed （搜索 "robot arena" 或 "game map"）
   - Poly Haven：https://polyhaven.com/models （免费高质量模型）
   - glTF Sample Models：https://github.com/KhronosGroup/glTF-Sample-Models/tree/master/2.0

2. **重命名并放置**：
   ```
   下载的模型.glb  →  重命名为  →  rmuc2026.glb
   ```
3. **放置到正确目录**：
   ```
   resources/models/map/rmuc2026.glb
   ```

### 方式二：使用实际比赛地图模型

如果您有官方或自制的 RoboMaster 2026 地图模型：

#### 格式要求

- **推荐格式**：`.glb`（glTF Binary）
- **兼容格式**：`.gltf` + `.bin`（需要修改代码中的路径）

#### 文件准备

1. 确保模型文件名为 `rmuc2026.glb` 或 `rmuc2026.gltf`
2. 放置到 `resources/models/map/` 目录
3. 如果是 `.gltf` 格式，确保 `.bin` 数据文件也在同一目录

#### 模型优化建议

为了获得最佳性能，建议：

- **多边形数**：< 100,000 三角面
- **纹理大小**：≤ 2048x2048 像素
- **材质类型**：使用 PBR 材质（Metallic-Roughness 工作流）
- **压缩**：启用 Draco 压缩（可选）

## 目录结构

正确的文件放置：

```
SharkClientVue/
└── resources/
    └── models/
        └── map/
            ├── rmuc2026.glb      # 主模型文件（必需）
            └── data.bin          # 几何数据（仅 .gltf 格式需要）
```

## 模型格式转换

### 从其他格式转换为 glTF

#### 使用 Blender（免费，推荐）

1. 下载并安装 Blender：https://www.blender.org/download/
2. 导入您的模型（File → Import → 选择格式，如 .obj, .fbx, .dae）
3. 导出为 glTF：File → Export → glTF 2.0 (.glb/.gltf)
4. 导出设置：
   - Format: glTF Binary (.glb) ✅ 推荐
   - Include: Selected Objects / Visible Objects
   - Transform: +Y Up
   - Compression: 可选启用 Draco

#### 使用在线工具

- **gltf.report**：https://gltf.report/ （验证和优化）
- **glTF Viewer**：https://gltf-viewer.donmccurdy.com/ （预览）

### 从 CAD 软件导出

#### SolidWorks

1. 导出为 `.obj` 或 `.stl`
2. 使用 Blender 转换为 glTF（见上文）

#### Fusion 360

1. 导出为 `.obj` 格式
2. 使用 Blender 转换为 glTF

## 验证模型文件

在集成到 SharkClient 之前，建议先验证模型：

### 在线验证工具

访问 https://gltf-viewer.donmccurdy.com/ 并拖入您的 `.glb` 文件，检查：

- ✅ 模型正常显示
- ✅ 材质和纹理正确
- ✅ 比例合适（不要太大或太小）
- ✅ 没有错误警告

### 使用 VS Code 扩展（可选）

安装 "glTF Tools" 扩展：

1. 在 VS Code 中搜索并安装 `glTF Tools`
2. 右键点击 `.glb` 文件 → "glTF: Preview 3D Model"

## 常见问题

### Q1: 模型显示全黑？

**A**: 可能是缺少光照或材质问题

- 检查模型是否包含材质信息
- 在 MapView3D.vue 中增加环境光强度
- 确保模型使用 PBR 材质

### Q2: 模型太大或太小？

**A**: 调整相机位置或模型缩放

```typescript
// 在 MapView3D.vue 的 loadModel() 函数中添加：
model.scale.set(0.1, 0.1, 0.1) // 缩小 10 倍
// 或
model.scale.set(2, 2, 2) // 放大 2 倍
```

### Q3: 模型位置偏移？

**A**: 调整模型中心点

```typescript
model.position.set(0, -5, 0) // 向下移动 5 单位
```

### Q4: 纹理丢失？

**A**: 确保纹理嵌入到 `.glb` 文件中

- 使用 Blender 导出时勾选 "Include → Embedded Textures"
- 或将纹理图片放置在模型同一目录

### Q5: 性能问题（卡顿）？

**A**: 优化模型

- 减少多边形数（使用 Blender 的 Decimate 修改器）
- 降低纹理分辨率
- 启用 Draco 压缩
- 关闭阴影渲染（修改 MapView3D.vue）

## 推荐资源

### 免费 3D 模型库

- **Sketchfab**：https://sketchfab.com/3d-models?features=downloadable&sort_by=-likeCount
- **Poly Haven**：https://polyhaven.com/models
- **Free3D**：https://free3d.com/
- **CGTrader Free**：https://www.cgtrader.com/free-3d-models

### glTF 学习资源

- **glTF 教程**：https://github.khronos.org/glTF-Tutorials/
- **Three.js 文档**：https://threejs.org/docs/
- **glTF 规范**：https://github.com/KhronosGroup/glTF

## 下一步

模型文件准备完成后：

1. 启动应用：`npm run dev`
2. 点击底部 Dock 的 "🗺️ 3D视图" 图标
3. 等待模型加载完成
4. 使用鼠标控制相机查看模型

详细使用说明请参考：`docs/3D_VIEW_GUIDE.md`

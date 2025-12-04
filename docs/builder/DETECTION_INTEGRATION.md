# 目标检测集成指南

## 📋 概述

已成功将 RM2025 视觉识别系统集成到 SharkClient 中，可以对实时图传视频流进行目标检测并在界面绘制识别结果。

**使用的是你现有的 FastAPI 生产级服务器** (`api_server.py`)，包含：

- ✅ YOLOv5 车辆/装甲板检测
- ✅ 装甲板颜色分类
- ✅ 3D 世界坐标转换（PnP）
- ✅ 批量推理优化
- ✅ WebSocket 实时推送

## 🏗️ 架构说明

```
SharkClient (Electron)
    ├─ Main Process: 管理 Python 子进程 (uvicorn)
    ├─ Renderer (Dashboard.vue):
    │   ├─ 捕获视频帧 (Canvas)
    │   ├─ 发送到 Python API (http://127.0.0.1:8000/detect)
    │   └─ 绘制检测框 (DetectionOverlay)
    └─ Python Server (api_server.py - FastAPI):
        ├─ YOLOv5Detector (车辆检测)
        ├─ ArmorLightClassifier (装甲板分类)
        └─ PixelToWorld (3D 坐标转换)
```

## 🚀 使用步骤

### 1️⃣ 安装 Python 依赖

在 `RM2025-Radar-Algorithm` 目录下运行：

```powershell
cd e:\desktop\WebVision\RM2025-Radar-Algorithm
pip install fastapi uvicorn[standard] opencv-python numpy pillow torch torchvision pyyaml
```

### 2️⃣ 准备模型和配置

确保以下文件存在：

- `config/params.yaml` - 配置文件
- 模型权重文件（在 `config/params.yaml` 中指定路径）

**检查配置**：
编辑 `config/params.yaml`，确保 `car_detector.weights` 指向有效模型：

```yaml
car_detector:
  weights: 'weights/car_yolov5.pt' # 你的模型路径
  img_size: [640, 640]
```

### 3️⃣ 启动应用

在 SharkClient 目录运行：

```powershell
cd e:\desktop\SharkClientVue\shark_client_vue
npm run dev
```

应用会自动启动 FastAPI 服务器（端口 8000）。

### 4️⃣ 使用检测功能

1. **连接视频源**: 按 `P` 键打开菜单，选择摄像头或视频文件，点击连接（或按 `C` 键）
2. **启动检测**: 按 `D` 键启动目标检测
3. **查看结果**: 检测框会实时绘制在视频上，左下角显示检测数量

## ⌨️ 快捷键

| 按键  | 功能                       |
| ----- | -------------------------- |
| `P`   | 打开/关闭设置菜单          |
| `C`   | 连接视频源                 |
| `D`   | 开启/关闭目标检测          |
| `F11` | 全屏切换（需在设置中启用） |

## 🎨 检测框颜色

- 🟢 绿色: 装甲板 (armor)
- 🔴 红色: 车辆 (car)
- 🟡 黄色: 机器人 (robot)
- 🔵 青色: 基地 (base)

## 🔧 配置调整

### 修改检测频率

编辑 `Dashboard.vue` 第 75 行：

```typescript
detectionInterval = window.setInterval(() => {
  captureAndDetect()
}, 200) // 200ms = 5 FPS，可改为 100ms = 10 FPS
```

### 修改置信度阈值

在 `config/params.yaml` 中调整：

```yaml
car_detector:
  conf_threshold: 0.25 # 置信度阈值
  iou_threshold: 0.45 # NMS IoU 阈值
```

### 自定义类别名称

编辑 `api_server.py` 中的 `/detect` 端点：

```python
class_names = {0: 'car', 1: 'armor', 2: 'robot'}  # 根据你的模型调整
```

### 修改服务器端口

如需更改端口（默认 8000）：

1. 编辑 `src/main/index.ts` 第 60 行：`const PYTHON_SERVER_PORT = 8000`
2. 编辑 `Dashboard.vue` 中的 fetch URL
3. 修改 uvicorn 启动参数：`'--port', '8000'`

## 📊 性能优化

### 降低分辨率

在 `Dashboard.vue` 的 `captureAndDetect()` 中：

```typescript
canvas.width = video.videoWidth / 2 // 降低一半分辨率
canvas.height = video.videoHeight / 2
```

### 使用 GPU 加速

确保安装了 CUDA 版本的 PyTorch：

```bash
pip install torch torchvision --index-url https://download.pytorch.org/whl/cu118
```

## 🐛 故障排查

### Python 服务器未启动

检查控制台日志：

```
[Main] 启动 Python 检测服务器 (FastAPI)...
[Python Server] INFO:     Started server process
[Python Server] INFO:     Uvicorn running on http://127.0.0.1:8000
```

手动测试服务器：

```powershell
cd e:\desktop\WebVision\RM2025-Radar-Algorithm
python -m uvicorn server.api_server:app --host 127.0.0.1 --port 8000
```

访问健康检查：`http://127.0.0.1:8000/docs`（FastAPI 自动文档）

### 缺少依赖

如果报错 `ModuleNotFoundError`，安装缺失的包：

```powershell
pip install fastapi uvicorn opencv-python torch torchvision pyyaml
```

### 模型文件未找到

检查 `config/params.yaml` 中的路径是否正确：

```yaml
car_detector:
  weights: 'path/to/your/model.pt' # 确保文件存在
```

### 检测失败

1. 确认视频已连接并播放
2. 打开浏览器开发者工具（F12）查看网络请求
3. 检查 Python 控制台错误信息
4. 确认 GPU/CPU 推理正常运行

### 性能卡顿

1. 降低检测频率 (200ms → 500ms)
2. 降低图像分辨率（在 `captureAndDetect()` 中）
3. 减小 batch size（在 `api_server.py` 中）
4. 使用 GPU 加速（安装 CUDA 版 PyTorch）

## 🔄 高级功能

### 使用现有的完整检测流程

你的 `api_server.py` 已经包含完整功能，包括：

- 装甲板颜色分类
- 3D 世界坐标转换
- 批量推理优化

检测结果包含更多信息：

```json
{
  "success": true,
  "detections": [
    {
      "bbox": [100, 200, 300, 400],
      "class": 1,
      "confidence": 0.85,
      "label": "red_armor",
      "center": [200, 300]
    }
  ]
}
```

### 使用 WebSocket 实时推送

`api_server.py` 支持 WebSocket 连接：

```javascript
// 在 Dashboard.vue 中添加
const ws = new WebSocket('ws://127.0.0.1:8000/ws/tracks')
ws.onmessage = (event) => {
  const data = JSON.parse(event.data)
  console.log('实时跟踪数据:', data)
}
```

### 集成多目标跟踪

修改 `api_server.py` 引入跟踪器：

```python
from tracker.CascadeMatchTracker import CascadeMatchTracker
tracker = CascadeMatchTracker()
# 在推理循环中更新跟踪
tracks = tracker.update(detections)
```

## 📝 代码文件清单

### Electron 侧

- `src/main/index.ts`: Python 子进程管理 (第 58-105 行)
  - 使用 uvicorn 启动 FastAPI 服务器
  - 端口 8000
- `src/preload/index.ts`: IPC API 暴露 (第 48-52 行)
- `src/preload/index.d.ts`: TypeScript 类型定义 (第 36-41 行)

### 渲染器侧

- `src/renderer/src/views/Dashboard.vue`: 主检测逻辑 (第 29-111 行)
  - 按 D 键切换检测
  - 每 200ms 捕获一帧发送到 API
  - API 地址：`http://127.0.0.1:8000/detect`
- `src/renderer/src/components/DetectionOverlay.vue`: Canvas 绘制组件

### Python 侧 (RM2025-Radar-Algorithm)

- `server/api_server.py`: FastAPI 生产级服务器
  - `/detect` - 兼容前端的简化接口
  - `/infer_frame` - 完整推理接口
  - `/ws/ingest` - WebSocket 高帧率输入
  - `/ws/tracks` - WebSocket 实时推送
- `server/detection_api.py`: 简化版（可选，用于快速测试）

### 配置文件

- `config/params.yaml`: 模型和算法参数
- `config/device.yaml`: 设备配置（相机、串口）

## 🎯 后续扩展

- [ ] 添加跟踪功能 (BotSORT/ByteTrack)
- [ ] 显示目标 ID 和轨迹
- [ ] 增加统计信息（FPS、平均置信度）
- [ ] 支持多模型切换
- [ ] 导出检测日志

---

**祝使用愉快！如有问题请查看控制台日志。**

# 目标检测集成指南

> 本文档针对 **SharkClientVue + SharkVisionLiteServer** 最新架构，涵盖渲染层 Canvas 抽帧、FastAPI 推理服务以及 Vue 渲染层联动流程。

## 📋 总览

- 客户端（Electron + Vue）负责 WebRTC 图传、HUD、检测结果可视化。
- 主进程负责 Python FastAPI 推理服务和文件 I/O，通过 IPC 提供检测控制、文件选择等能力。
- 服务端（`SharkVisionLiteServer/server/main.py`）基于 ONNX Runtime，默认使用 TensorRT/CUDA/DirectML/CPU 自动降级，**不再进行降采样**，按客户端提供的分辨率推理。

## 🏗️ 数据流架构

```
SharkClient (Electron)
  ├─ Main Process
  │   ├─ 启动/监控 FastAPI 推理服务 (uvicorn → SharkVisionLiteServer)
  │   ├─ 管理本地文件/摄像头权限、读取配置、持久化设置
  │   └─ 通过 IPC 暴露 detection / 选择文件等 API
  ├─ Preload
  │   └─ 将 detection / select-file 等能力映射到 window.api
  └─ Renderer (Dashboard.vue)
      ├─ 摄像头/视频文件：使用 <video> 元素播放，并通过 Canvas 抓帧
      ├─ 每帧通过 HTTP POST /detect 推送到 FastAPI
      └─ DetectionOverlay.vue 根据视频窗口尺寸重绘检测框

FastAPI (SharkVisionLiteServer/server/main.py)
  ├─ 装甲板 ONNX 模型
  ├─ 车辆 ONNX 模型
  ├─ NMS / Team 颜色映射
  └─ /detect /detect/armor /detect/car 等 REST 接口
```

## 🚀 启动流程

### 1️⃣ 准备 Python 推理环境（SharkVisionLiteServer）

```powershell
cd c:\Users\Administrator\SharkVisionLiteServer
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt

# 如果需要 GPU：
pip uninstall onnxruntime
pip install onnxruntime-gpu==1.23.2
```

模型文件默认位于 `model/armor.onnx`、`model/car.onnx`，无需额外配置。如需自定义路径可修改 `server/main.py` 顶部的 `armor_model_path`、`car_model_path`。

### 2️⃣ 启动 Electron 客户端

```powershell
cd c:\Users\Administrator\SharkClientVue
npm install
npm run dev
```

首次按 `D` 键开启检测时，主进程会自动：

1. 终止已有 FastAPI 进程。
2. 在 `SharkVisionLiteServer` 目录下通过 `python -m uvicorn server.main:app` 拉起服务（默认 8000）。

### 3️⃣ Dashboard 操作

1. `P` 打开设置，选择「本地摄像头」或「视频文件」。
2. `C` 连接视频源。
3. `D` 启动检测（服务状态徽章会显示 启动中 → 运行中）。
4. 观看 DetectionOverlay 中的装甲/车辆框、左下角 HUD 的 FPS/延迟统计。

## 🔧 Canvas 抽帧说明

- 无论是摄像头还是本地视频文件，最终都通过 `<video>` 元素播放，再利用离屏 Canvas 抓帧并导出 `data:image/jpeg`。
- 本地视频文件通过 `local-file://` 自定义协议加载，不需要额外的解码子进程，Electron/Chromium 会自动利用 GPU 解码。
- `frameSkipConfig.targetFps` 决定 `requestAnimationFrame` 抓帧频率；`quality` (JPEG) 控制带宽与画质；`autoAdjust` 根据往返延迟在 1~30 FPS 间动态调节。
- 由于不再经过 FFmpeg 缩放，`videoWidth/videoHeight` 总是与源素材一致，DetectionOverlay 直接使用这些尺寸进行等比缩放即可。

## 🧠 FastAPI 服务要点

- `MAX_INPUT_SIZE` 配置已移除，服务端不做降采样，`DetectionServer.detect_all` 会基于输入分辨率推理并返回实际 `image_size`。
- `/detect` 返回结构：

```json
{
  "success": true,
  "detections": [...],
  "armor_count": 2,
  "car_count": 1,
  "total_count": 3,
  "image_size": {"width": 1920, "height": 1080},
  "inference_time": 0.032,
  "timestamp": 1732260000.0
}
```

- 客户端在 `scaleDetections()` 内根据 `image_size` 与本地 video 元素尺寸自动换算坐标，确保不同分辨率下也能准确绘制。

## ⚙️ 关键配置

### 客户端 (`Dashboard.vue`)

```ts
const frameSkipConfig = ref({
  targetFps: 5,
  quality: 0.8,
  autoAdjust: true,
  maxLatency: 200
})
```

- `autoAdjust` 会根据往返延迟自动提升/降低帧率（范围 1~30FPS）。
- `videoSize` 始终与 `<video>` 元素同步，DetectionOverlay 据此等比缩放。
- `window.api.detection.*` 用于控制 FastAPI 推理服务。

### 服务端 (`server/main.py`)

- `FORCE_PROVIDER`：通过环境变量 `ONNX_PROVIDER` 强制 `tensorrt` / `cuda` / `directml` / `cpu`。
- `DetectionServer.detect_hardware()` 会打印当前 GPU/CPU 能力，日志中可看到实际执行 Provider。
- 所有端点均复用同一份 PIL Image，推理结束后立即释放内存，适配 30+FPS 的请求频率。

## 📊 性能建议

| 场景        | 建议设置                                                   |
| ----------- | ---------------------------------------------------------- |
| 赛事/低延迟 | `targetFps=15`, `quality=0.75`（确保 GPU 有余量）          |
| 常规测试    | `targetFps=5`, `quality=0.8`（默认）                       |
| 远程/带宽低 | `targetFps=2`, `quality=0.6`（必要时在 Canvas 中降分辨率） |

- 请确保 `ffmpeg-static` 内置的二进制可访问 NVIDIA GPU 驱动，否则会自动退回 CPU 解码（性能下降明显）。
- 如果渲染器仍需手动降采样，可在发送前调整 Canvas 尺寸，但**务必同步 videoWidth/videoHeight**，否则 DetectionOverlay 会错位。

## 🐛 故障排查

| 问题                        | 排查步骤                                                                                                                          |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| FastAPI 未启动 / 端口被占用 | 查看主进程日志 `[Main] 端口 8000 被进程占用`，自动调用 `taskkill`，如仍失败手动释放端口并重启。                                   |
| Overlay 坐标错位            | 打开 DevTools，查看 `/detect` 响应中的 `image_size` 是否与 videoSize 不一致；必要时调用 `updateVideoSizeFromElement()` 重新同步。 |
| 服务端性能不足              | 安装 `onnxruntime-gpu` + 最新 CUDA/TensorRT，或降低客户端 `targetFps`/`maxWidth`。                                                |
| HTTP 429/连接过多           | 检查是否重复调用 `startDetectionLoop`，确保 `detectionEnabled` 状态同步。                                                         |

## 🗂️ 相关文件速查

- `src/main/index.ts`：Python 服务管理 + IPC (`detection:*`、窗口控制、文件读取)。
- `src/preload/index.ts` / `index.d.ts`：`window.api.detection`、窗口控制、文件选择等桥接。
- `src/renderer/src/views/Dashboard.vue`：检测循环、自动帧率调节、视频尺寸同步。
- `SharkVisionLiteServer/server/main.py`：FastAPI 入口，现已默认使用原始输入推理。
- `SharkVisionLiteServer/server/Server.py`：DetectionServer 核心逻辑（ONNX Session、NMS、硬件检测）。

---

如需进一步扩展（多目标跟踪、WebSocket 推送、日志上报等），建议在 SharkVisionLiteServer 新增 REST/WebSocket 端点，再通过 `window.api` 拓展 IPC。欢迎根据项目需要继续演进。💡

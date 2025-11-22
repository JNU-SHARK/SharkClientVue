# SharkVisionLiteServer 对接指南

## 📋 概述

SharkClientVue 已成功集成 SharkVisionLiteServer 作为AI检测后端。本文档说明如何正确配置和使用。

## 🔌 对接架构

```
┌─────────────────────────────────────────────────────────────┐
│  SharkClientVue (Electron 客户端)                           │
│  ┌──────────────┐      ┌──────────────┐                     │
│  │ Dashboard.vue │─────▶│ 检测 API     │                     │
│  │ (WebRTC视频)  │      │ (HTTP POST)  │                     │
│  └──────────────┘      └──────────────┘                     │
│         │                     │                              │
│         └─────────────────────┘                              │
│                 │                                            │
└─────────────────┼────────────────────────────────────────────┘
                  │ HTTP POST /detect
                  │ Base64 JPEG → JSON detections
                  ▼
┌─────────────────────────────────────────────────────────────┐
│  SharkVisionLiteServer (Python 后端)                        │
│  ┌──────────────┐      ┌──────────────┐                     │
│  │ FastAPI      │─────▶│ ONNX Runtime │                     │
│  │ main.py      │      │ 模型推理     │                     │
│  └──────────────┘      └──────────────┘                     │
│                                                              │
│  模型: armor.onnx (装甲板) + car.onnx (车辆)                │
└─────────────────────────────────────────────────────────────┘
```

## 🚀 快速开始

### 1. 准备 SharkVisionLiteServer

确保 SharkVisionLiteServer 已正确安装在以下位置：

```
c:\Users\Administrator\SharkVisionLiteServer\
├── server/
│   ├── main.py          # FastAPI 主服务器
│   └── Server.py        # 检测引擎
├── model/
│   ├── armor.onnx       # 装甲板检测模型
│   └── car.onnx         # 车辆检测模型
└── requirements.txt
```

### 2. 配置客户端

1. 启动 SharkClientVue
2. 按 Tab 键打开底部导航栏
3. 点击 "设置" (⚙️)
4. 在 "后端服务器" 部分：
   - **Python 工程路径**: 输入或浏览选择 `c:\Users\Administrator\SharkVisionLiteServer`
   - 点击 **"启动服务器"** 按钮

### 3. 使用检测功能

1. 返回 "图传" 页面
2. 按 **P** 键打开视频设置
3. 选择视频源并连接
4. 按 **D** 键启动目标检测

## 🔧 技术细节

### 服务器启动流程

```typescript
// 1. 用户在设置页面点击"启动服务器"
Settings.vue: handleStartPythonServer()
    ↓
// 2. 通过 IPC 发送路径到主进程
window.api.startPythonServer(path)
    ↓
// 3. 主进程启动 Python 子进程
main/index.ts: startPythonServer()
    ↓ spawn('python', ['server/main.py'])
// 4. FastAPI 服务器在 http://127.0.0.1:8000 启动
```

### 检测请求流程

```typescript
// 1. 用户按 D 键启动检测
Dashboard.vue: toggleDetection()
    ↓
// 2. 启动检测循环 (5 FPS)
startDetectionLoop() → setInterval(200ms)
    ↓
// 3. 每次循环捕获视频帧
captureAndDetect()
    ↓ canvas.toDataURL('image/jpeg', 0.8)
// 4. POST 到检测服务器
fetch('http://127.0.0.1:8000/detect', {
    body: JSON.stringify({ image: base64Data })
})
    ↓
// 5. 渲染检测框
DetectionOverlay.vue: 绘制边界框和标签
```

### API 接口

#### POST /detect

**请求**:
```json
{
  "image": "data:image/jpeg;base64,...",
  "armor_conf": 0.25,      // 可选: 装甲板置信度
  "car_conf": 0.25,        // 可选: 车辆置信度
  "iou_threshold": 0.45,   // 可选: NMS IoU 阈值
  "max_size": 1280         // 可选: 输入图像最大尺寸
}
```

**响应**:
```json
{
  "success": true,
  "detections": [
    {
      "bbox": [100, 200, 300, 400],  // 原始图像坐标
      "class_id": 2,
      "class_name": "B3",
      "confidence": 0.85,
      "team": "blue"
    }
  ],
  "armor_count": 2,
  "car_count": 1,
  "total_count": 3,
  "inference_time": 0.030,
  "timestamp": 1700000000.0
}
```

## ⚙️ 配置选项

### 客户端配置

编辑 `src/main/index.ts`:

```typescript
const PYTHON_SERVER_PORT = 8000  // FastAPI 端口
const DETECTION_FPS = 5          // 检测帧率（在 Dashboard.vue）
const DETECTION_INTERVAL = 200   // 检测间隔（毫秒）
```

### 服务器配置

SharkVisionLiteServer 支持环境变量配置：

```powershell
# 强制使用特定硬件加速
$env:ONNX_PROVIDER="tensorrt"  # TensorRT (最快)
$env:ONNX_PROVIDER="cuda"      # CUDA
$env:ONNX_PROVIDER="directml"  # DirectML (通用GPU)
$env:ONNX_PROVIDER="cpu"       # CPU (最慢)

# 输入图像尺寸限制
$env:MAX_INPUT_SIZE="1280"     # 默认值，平衡速度和精度
```

## 🐛 故障排查

### 问题：服务器无法启动

**症状**: 点击"启动服务器"后状态显示"启动失败"

**解决方案**:
1. 检查路径是否正确指向 SharkVisionLiteServer 根目录
2. 确认 `server/main.py` 文件存在
3. 查看 VS Code 开发者工具控制台 (Ctrl+Shift+I) 的错误信息
4. 检查 Python 环境：
   ```powershell
   python --version  # 需要 Python 3.12+
   pip list | findstr "fastapi"  # 检查依赖
   ```

### 问题：检测无响应

**症状**: 按 D 键后没有检测框显示

**解决方案**:
1. 检查服务器状态：访问 http://127.0.0.1:8000/health
2. 查看浏览器控制台 (F12) 的网络错误
3. 确认视频流已连接（按 C 键连接摄像头）
4. 检查端口占用：
   ```powershell
   netstat -ano | findstr :8000
   ```

### 问题：检测速度慢

**症状**: 帧率低于 30 FPS

**解决方案**:
1. 检查硬件加速：访问 http://127.0.0.1:8000/hardware
2. 安装 CUDA 或 TensorRT（NVIDIA GPU）
3. 降低输入分辨率：
   ```typescript
   // Dashboard.vue
   const VIDEO_CONSTRAINTS = {
     width: { ideal: 640 },   // 从 1280 降低
     height: { ideal: 480 }   // 从 720 降低
   }
   ```

### 问题：路径未保存

**症状**: 每次重启需要重新输入路径

**解决方案**:
- 路径会自动保存到 `%APPDATA%\shark_client_vue\settings.json`
- 如果未保存，检查文件权限
- 手动创建设置文件：
  ```json
  {
    "pythonProjectPath": "c:\\Users\\Administrator\\SharkVisionLiteServer"
  }
  ```

## 📊 性能优化

### 客户端优化

1. **降低检测帧率**（节省带宽）：
   ```typescript
   // Dashboard.vue
   const DETECTION_FPS = 3  // 从 5 降低到 3
   ```

2. **JPEG 质量调整**：
   ```typescript
   // Dashboard.vue - captureAndDetect()
   const imageData = canvas.toDataURL('image/jpeg', 0.6)  // 从 0.8 降低
   ```

### 服务器优化

1. **TensorRT 加速**（NVIDIA GPU）：
   - 首次运行会构建引擎（30-60秒）
   - 后续运行直接加载缓存
   - 速度提升：15-20ms/帧 vs 30ms/帧 (CUDA)

2. **降采样优化**：
   ```python
   # 默认配置（已在 main.py 中）
   MAX_INPUT_SIZE = 1280  # 1920x1080 → 1280x720
   ```

3. **批处理**（未实现，仅建议）：
   - 当前为单帧处理
   - 可改为批量处理提高吞吐量

## 🔐 安全注意事项

1. **本地通信**: 服务器仅监听 127.0.0.1，不暴露到外网
2. **进程管理**: 客户端关闭时自动终止 Python 子进程
3. **端口清理**: 自动清理残留的 8000 端口进程

## 📚 相关文档

- **SharkVisionLiteServer**: 
  - [README](../../SharkVisionLiteServer/README.md)
  - [快速入门](../../SharkVisionLiteServer/Docs/QUICKSTART.md)
  - [CUDA 安装](../../SharkVisionLiteServer/Docs/CUDA_INSTALLATION_GUIDE.md)
  
- **SharkClientVue**:
  - [项目结构](./PROJECT_STRUCTURE.md)
  - [检测集成](./DETECTION_INTEGRATION.md)

## 🎯 下一步

- [ ] 添加服务器健康检查 UI
- [ ] 支持多个后端服务器切换
- [ ] 添加检测结果统计面板
- [ ] 支持录制检测结果
- [ ] 添加模型热加载

## 📞 支持

如遇到问题，请：
1. 查看开发者控制台日志 (Ctrl+Shift+I)
2. 检查服务器日志输出
3. 访问 http://127.0.0.1:8000/docs 查看 API 文档

# 🚀 快速开始 - SharkClient 目标检测

## ✅ 当前状态

已完成集成！现在使用**测试模式**（无需模型文件）。

**✅ 修复完成**：

- ✅ 路径问题已解决（使用绝对路径）
- ✅ Python 启动问题已解决（使用 shell: true）
- ✅ Unicode 编码问题已解决（移除 emoji）
- ✅ 服务器可以正常启动（PID: 显示正常）

## 📦 第一步：安装 Python 依赖

```powershell
cd e:\desktop\WebVision\RM2025-Radar-Algorithm
pip install fastapi "uvicorn[standard]" pillow
```

**注意**：可能会看到 NumPy 警告（Python 3.14兼容性），**完全可以忽略**，不影响功能。

## 🎮 第二步：启动应用

```powershell
cd e:\desktop\SharkClientVue\shark_client_vue
npm run dev
```

应用会自动启动 Python 测试服务器！

## 🎯 第三步：使用检测

1. **按 `C` 键** - 连接摄像头或视频文件
2. **按 `D` 键** - 开启目标检测
   - 或点击左下角 `检测` 状态旁的按钮（UI 交互）
3. **查看结果** - 视频上会显示彩色检测框

---

## 🔧 测试模式 vs 完整模式

### 当前：测试模式 ✅

- ✅ 无需模型文件
- ✅ 返回模拟检测结果（3个固定框）
- ✅ 快速验证界面功能
- 📍 使用 `server/test_server.py`

### 升级到完整模式

如果你有训练好的模型文件：

1. **安装 PyTorch**:

```powershell
pip install torch torchvision
```

2. **准备模型文件**:
   - 将模型放到 `weights/` 目录
   - 编辑 `config/params.yaml` 配置路径

3. **切换服务器**:  
   编辑 `src/main/index.ts` 第 71-73 行：

```typescript
// 从:
pythonProcess = spawn('python', ['server/test_server.py'], {

// 改为:
pythonProcess = spawn('python', [
  '-m', 'uvicorn',
  'server.api_server:app',
  '--host', '127.0.0.1',
  '--port', '8000'
], {
```

---

## ⌨️ 快捷键

| 按键  | 功能                       |
| ----- | -------------------------- |
| `P`   | 打开/关闭设置菜单          |
| `C`   | 连接视频源                 |
| `D`   | 开启/关闭目标检测          |
| `E`   | 打开准星设置               |
| `F11` | 全屏切换（需在设置中启用） |

---

## 🐛 故障排查

### Python 服务器未启动

查看 Electron 控制台：

```
[Main] 启动 Python 检测服务器 (FastAPI)...
[Python Server] 🚀 启动测试服务器（模拟检测模式）
```

手动测试：

```powershell
cd e:\desktop\WebVision\RM2025-Radar-Algorithm
python server/test_server.py
```

访问 `http://127.0.0.1:8000/docs` 查看 API 文档。

### NumPy 警告

Python 3.14 + NumPy 有兼容性警告，**可以忽略**。不影响功能。

### 检测框不显示

1. 确认已按 `C` 连接视频
2. 确认已按 `D` 启动检测
3. 查看左下角状态：`检测: 运行中 (3)`

---

## 📊 测试模式返回的数据

每帧返回 3 个固定检测框：

- 红色装甲板（置信度 85%）
- 蓝色装甲板（置信度 72%）
- 车辆（置信度 68%）

---

**开始使用吧！** 🎉  
有问题查看完整文档：`DETECTION_INTEGRATION.md`

# 检测UI重设计 - 超电条样式

## 🎮 设计目标

将传统的矩形检测框升级为游戏HUD风格的超电条显示，增强视觉体验和信息密度。

## ✨ 新设计特性

### 1. 超电条样式血量显示

**位置**: 目标上方 10px  
**尺寸**: 最小 200px 宽 × 35px 高（根据目标宽度自适应）

**组成部分**:

```
┌─────────────────────────────────────┐
│ R3 85%  █████████████████░░░░░  92  │  ← 血量条
└─────────────────────────────────────┘
     │        │                   │
   编号    置信度              血量百分比
```

### 2. 视觉层次

#### 配色方案（高对比度科幻风格）

- **红方**:
  - 主色: `#FF4444` (鲜红)
  - 次色: `#FF8888` (浅红)
  - 发光: `rgba(255, 68, 68, 0.6)`
  - 暗色: `#AA0000`

- **蓝方**:
  - 主色: `#44AAFF` (青蓝)
  - 次色: `#88CCFF` (浅蓝)
  - 发光: `rgba(68, 170, 255, 0.6)`
  - 暗色: `#0066AA`

- **中立**:
  - 主色: `#FFD700` (金色)
  - 次色: `#FFEB99` (浅金)
  - 发光: `rgba(255, 215, 0, 0.6)`
  - 暗色: `#CC9900`

#### 血量渐变逻辑

```typescript
if (health > 60%) {
  // 高血量 - 队伍主色渐变
  gradient: primary → secondary
} else if (health > 30%) {
  // 中等血量 - 黄色警告
  gradient: #FFAA00 → #FFDD44
} else {
  // 低血量 - 红色危险
  gradient: #FF3333 → #FF6666
}
```

### 3. UI 元素

#### 左侧: 车辆信息

- **编号**: 18px 粗体 (如 "R3", "B7")
- **置信度**: 12px 小字 (如 "85%")
- **字体**: Microsoft YaHei, Consolas

#### 右侧: 血量条

- **背景**: 深灰色 `rgba(50, 50, 50, 0.8)`
- **填充**: 根据血量百分比的渐变色
- **分段线**: 4段标记（25%、50%、75%）
- **百分比**: 居中白色数字

#### 定位标记（取代边界框）

- **十字准星**: 8px × 8px
- **中心点**: 3px 半径圆点
- **发光效果**: 6px 模糊
- **连接线**: 虚线连接血量条和目标中心

### 4. 智能去重

**问题**: 同一目标多个检测框  
**解决**: 按类别名称分组，只保留置信度最高的

```typescript
const bestDetections = new Map<string, Detection>()
props.detections.forEach((det) => {
  const existing = bestDetections.get(det.class_name)
  if (!existing || det.confidence > existing.confidence) {
    bestDetections.set(det.class_name, det)
  }
})
```

## 📊 数据流程

### 当前阶段（模拟数据）

```
初始化 (onMounted)
    ↓
生成随机血量 (40-100%)
    ↓
定时器更新 (100ms)
    ↓
微小波动 (±1%)
    ↓
重绘 Canvas
```

### 未来集成（真实数据）

```
服务器返回
{
  "class_name": "R3",
  "confidence": 0.85,
  "health": 0.67,  ← 新增字段
  "bbox": [...]
}
    ↓
直接使用 health 字段
    ↓
实时显示真实血量
```

## 🎨 绘制流程

```typescript
drawDetections() {
  // 1. 清空画布
  ctx.clearRect(...)

  // 2. 遍历检测结果（已去重）
  bestDetections.forEach(det => {
    // 3. 计算坐标
    const centerX, centerY = getBboxCenter(det.bbox)
    const barX, barY = calculateBarPosition(centerX, y1)

    // 4. 绘制血量条
    drawHealthBar(ctx, barX, barY, ...)

    // 5. 绘制定位标记
    drawLocationMarker(ctx, centerX, centerY, ...)

    // 6. 绘制连接线
    drawConnectingLine(ctx, barY, centerY, ...)
  })
}
```

## 🔧 技术细节

### Canvas 渲染优化

- **高 DPI 支持**: 自动检测 `devicePixelRatio`
- **双缓冲**: 每次完整重绘（100ms 间隔）
- **抗锯齿**: 阴影和发光效果平滑过渡

### 字体渲染

```typescript
// 主文字（车辆编号）
font: 'bold 18px "Microsoft YaHei", "Consolas", monospace'

// 置信度
font: 'bold 12px "Consolas", monospace'

// 血量百分比
font: 'bold 14px "Consolas", monospace'
```

### 发光效果

```typescript
ctx.shadowColor = colors.glow
ctx.shadowBlur = 6 - 8 // 根据元素大小调整
ctx.stroke() / ctx.fill()
ctx.shadowBlur = 0 // 重置阴影避免叠加
```

## 📐 尺寸规范

| 元素       | 宽度                    | 高度 | 备注     |
| ---------- | ----------------------- | ---- | -------- |
| 血量条     | max(200px, bbox宽\*1.2) | 35px | 自适应   |
| 车辆编号区 | 55px                    | 35px | 固定     |
| 血量条区   | 剩余宽度-20px           | 23px | 上下留边 |
| 定位标记   | 16px                    | 16px | 十字准星 |
| 中心点     | 6px 直径                | -    | 圆形     |
| 连接线     | 1px                     | 可变 | 虚线     |

## 🧪 测试场景

### 场景 1: 单目标

- **输入**: 1 个 R3 检测
- **预期**: 红色血量条，编号 "R3"，置信度 "85%"，血量条颜色根据健康度变化

### 场景 2: 多目标

- **输入**: R3, R5, B3, B7 同时存在
- **预期**: 4 个不同颜色的血量条，红方用红色，蓝方用蓝色

### 场景 3: 重复检测

- **输入**: R3 有 3 个检测框（85%, 78%, 92%）
- **预期**: 只显示 1 个血量条（92% 置信度）

### 场景 4: 低血量

- **输入**: health = 0.25
- **预期**: 血量条显示红色危险色

## 💡 未来扩展

### 短期（数据集成）

- [ ] 从服务器获取真实血量数据
- [ ] 添加 `health` 字段到 API 响应
- [ ] 替换模拟数据为真实数据

### 中期（功能增强）

- [ ] 血量变化动画（平滑过渡）
- [ ] 受击闪烁效果
- [ ] 击杀标记（血量归零）
- [ ] 历史血量曲线

### 长期（视觉优化）

- [ ] 3D 效果（透视、倾斜）
- [ ] 粒子效果（能量流动）
- [ ] 音效集成（警告音）
- [ ] 可配置主题（颜色方案）

## 🔗 相关文件

- `src/renderer/src/components/DetectionOverlay.vue` - 主组件
- `docs/CLASS_LABEL_UPDATE.md` - 之前的标签更新文档
- `docs/DETECTION_INTEGRATION.md` - 检测集成文档

## 📅 更新日期

2025-01-22

## 🎯 效果对比

### 修改前（传统边界框）

```
┌──────────────┐
│   R3 85%     │ ← 标签
├──────────────┤
│              │
│      +       │ ← 检测框 + 准星
│              │
└──────────────┘
```

### 修改后（超电条样式）

```
┌─────────────────────────────┐
│ R3 85% ████████████░░  78   │ ← 血量条（目标上方）
└──────────┬──────────────────┘
           ┊ ← 虚线连接
           +  ← 简化定位标记
```

**优势**:
✅ 更清晰的信息层次  
✅ 减少视觉干扰（无完整边界框）  
✅ 游戏化体验（类似 FPS HUD）  
✅ 直观的健康状态（颜色渐变）  
✅ 去重逻辑（避免重复显示）

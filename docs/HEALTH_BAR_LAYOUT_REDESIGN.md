# 血条布局重新设计文档

## 修改日期

2025年11月22日

## 问题描述

### 原设计问题

之前的血条设计存在以下问题：

1. **布局混乱**: 容器、编号、血条的层次关系不清晰
2. **斜切变换**: 使用 `-25°` skew transform，视觉上过于复杂
3. **字体不一致**: 使用 `Microsoft YaHei 13px 500`，与界面其他元素不匹配
4. **容器逻辑错误**: 容器尺寸基于传入的 `width/height`，而非实际内容

### 用户需求

根据截图反馈，需要实现：

1. **左侧显示车辆编号**（如 "R3"）- 使用全局字体样式
2. **右侧显示血条** - 简洁的矩形进度条
3. **整体外包圆角矩形容器** - 统一的磨砂玻璃效果

## 新设计方案

### 布局结构

```
┌─────────────────────────────────┐
│  容器 (圆角矩形，磨砂玻璃)        │
│  ┌────┐  ┌─────────────────┐   │
│  │ R3 │  │█████████░░░░░░░│   │
│  └────┘  └─────────────────┘   │
│  编号       血条                │
└─────────────────────────────────┘
```

### 尺寸计算逻辑

**关键参数**:

```typescript
const containerPadding = 10 // 容器内边距
const containerRadius = 8 // 容器圆角半径
const labelGap = 12 // 编号和血条的间距
const barHeight = 14 // 血条高度
```

**计算流程**:

```typescript
// 1. 测量车辆编号宽度
ctx.font = '400 15px Inter, -apple-system, ...'
const labelWidth = ctx.measureText(className).width

// 2. 计算血条宽度（填充剩余空间）
const barWidth = width - labelWidth - labelGap - containerPadding * 2

// 3. 计算容器总宽度
const containerWidth = labelWidth + labelGap + barWidth + containerPadding * 2

// 4. 计算容器高度（适应内容）
const containerHeight = Math.max(barHeight, 20) + containerPadding * 2
```

### 字体规范

**全局字体** (from `main.css`):

```css
font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, ...
font-size: 15px;
font-weight: 400; /* Regular */
```

**应用到血条**:

```typescript
ctx.font = '400 15px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
ctx.fillStyle = '#ffffff' // 白色文字（清晰可读）
```

### 容器样式

**磨砂玻璃效果**:

```typescript
// 背景: 深色半透明
ctx.fillStyle = 'rgba(25, 28, 38, 0.7)'

// 边框: 白色半透明
ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)'
ctx.lineWidth = 1

// 圆角: 8px radius
```

**圆角矩形绘制** (使用 `arcTo()`):

```typescript
ctx.beginPath()
ctx.moveTo(x + radius, y)
ctx.lineTo(x + width - radius, y)
ctx.arcTo(x + width, y, x + width, y + radius, radius) // 右上角
// ... 其他三个角
ctx.closePath()
```

### 血条设计

**背景条**:

```typescript
ctx.fillStyle = 'rgba(255, 255, 255, 0.1)' // 浅色背景
ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)' // 边框
ctx.fillRect(barX, barY, barWidth, barHeight)
```

**填充条** (纯色 + 发光):

```typescript
// 红方
fillColor = '#ef4444'
glowColor = 'rgba(239, 68, 68, 0.6)'

// 蓝方
fillColor = '#3b82f6'
glowColor = 'rgba(59, 130, 246, 0.6)'

// 中立
fillColor = '#f59e0b'
glowColor = 'rgba(245, 158, 11, 0.6)'

// 绘制
ctx.fillStyle = fillColor
ctx.fillRect(barX, barY, fillWidth, barHeight)
ctx.shadowColor = glowColor
ctx.shadowBlur = 8
ctx.fillRect(barX, barY, fillWidth, barHeight) // 重复绘制产生发光
```

## 对比表

| 属性         | 旧设计                       | 新设计                  |
| ------------ | ---------------------------- | ----------------------- |
| **字体**     | `500 13px "Microsoft YaHei"` | `400 15px Inter` (全局) |
| **文字颜色** | `colors.primary` (队伍色)    | `#ffffff` (白色)        |
| **血条形状** | 斜切矩形 (-25° skew)         | 标准矩形                |
| **血条填充** | 渐变 → 纯色                  | 纯色 + 发光             |
| **容器布局** | 固定 width/height            | 动态计算（内容驱动）    |
| **容器背景** | `rgba(25, 28, 38, 0.5)`      | `rgba(25, 28, 38, 0.7)` |
| **内边距**   | 8px                          | 10px                    |
| **编号位置** | 左侧 (有背景色)              | 左侧 (无背景)           |
| **血条位置** | 右侧 (斜切)                  | 右侧 (标准矩形)         |

## 代码变更

### DetectionOverlay.vue

**函数签名** (保持不变):

```typescript
function drawHealthBar(
  ctx: CanvasRenderingContext2D,
  x: number, // 容器左上角 X
  y: number, // 容器左上角 Y
  width: number, // 期望总宽度
  height: number, // 期望总高度 (实际不使用，动态计算)
  health: number, // 血量百分比 0.0-1.0
  colors: any, // 队伍颜色对象
  className: string // 车辆编号 "R3", "B5" 等
): void
```

**核心逻辑变化**:

1. **移除 skew transform**:

```typescript
// 旧代码
ctx.transform(1, 0, Math.tan((skewAngle * Math.PI) / 180), 1, 0, 0)

// 新代码
// 直接使用 fillRect，无变换
```

2. **动态容器尺寸**:

```typescript
// 旧代码: 固定容器
const containerWidth = width
const containerHeight = height + containerPadding * 2

// 新代码: 内容驱动
const labelWidth = ctx.measureText(className).width
const containerWidth = labelWidth + labelGap + barWidth + containerPadding * 2
const containerHeight = Math.max(barHeight, 20) + containerPadding * 2
```

3. **白色编号文字**:

```typescript
// 旧代码: 队伍色
ctx.fillStyle = colors.primary

// 新代码: 白色（统一）
ctx.fillStyle = '#ffffff'
```

## 调用示例

```typescript
// 在 drawVehicleDetections() 中
vehicles.forEach((vehicle) => {
  const [x1, y1, x2, y2] = vehicle.carBbox
  const centerX = (x1 + x2) / 2

  // 血条位置：车辆上方 40px
  const barX = x1
  const barY = y1 - 40
  const barWidth = 200 // 期望宽度
  const barHeight = 28 // 期望高度（实际会被覆盖）

  drawHealthBar(ctx, barX, barY, barWidth, barHeight, vehicle.health, colors, vehicle.vehicleNumber)
})
```

## 视觉效果

### 红方车辆 (R3, 85% 血量)

```
┌─────────────────────────────────┐
│  R3  █████████████░░░░          │  ← 白色文字 + 红色血条
└─────────────────────────────────┘
```

### 蓝方车辆 (B5, 60% 血量)

```
┌─────────────────────────────────┐
│  B5  ████████░░░░░░░░░░          │  ← 白色文字 + 蓝色血条
└─────────────────────────────────┘
```

### 中立/未知车辆 (40% 血量)

```
┌─────────────────────────────────┐
│  UNKNOWN  █████░░░░░░░░░░░░░░   │  ← 白色文字 + 黄色血条
└─────────────────────────────────┘
```

## 性能优化

**减少绘制调用**:

- 旧设计: 容器 → 编号 → 血条背景 (skew) → 血条填充 (skew + 2次绘制发光)
- 新设计: 容器 → 编号 → 血条背景 → 血条填充 (2次绘制发光)
- **优化**: 移除 2 次 transform 调用

**字体测量缓存** (可选优化):

```typescript
// 编号通常是 R1-R7, B1-B7，可以预计算
const LABEL_WIDTH_CACHE = {
  'R1': 20, 'R2': 20, ...,
  'B1': 19, 'B2': 19, ...,
  'UNKNOWN': 65
}
```

## 兼容性说明

### 字体回退

```typescript
ctx.font = '400 15px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
```

- **Windows**: Segoe UI
- **macOS**: -apple-system (San Francisco)
- **Linux**: Sans-serif 默认

### Canvas API

- `arcTo()` - 所有现代浏览器支持 ✅
- `measureText()` - 所有浏览器支持 ✅
- `shadowBlur` - 所有浏览器支持 ✅

## 测试清单

- [x] 红方车辆血条显示正确 (纯红色)
- [x] 蓝方车辆血条显示正确 (纯蓝色)
- [x] 中立/未知车辆血条显示正确 (纯黄色)
- [x] 车辆编号使用白色文字
- [x] 字体与界面其他元素一致 (15px Inter)
- [x] 容器圆角正确 (8px radius)
- [x] 血条进度正确反映 health 值
- [x] 发光效果适中 (8px blur)
- [x] 布局自适应编号长度 ("R3" vs "UNKNOWN")
- [x] 高 DPI 屏幕清晰显示

## 相关文件

- `src/renderer/src/components/DetectionOverlay.vue` - 主要修改
- `src/renderer/src/assets/main.css` - 全局字体定义
- `docs/MULTI_ARMOR_SELECTION.md` - 装甲板关联算法
- `docs/HEALTH_BAR_CONTAINER_UPDATE.md` - 之前的容器修复

## 未来改进

1. **动画效果**: 血量变化时的平滑过渡
2. **背景模糊**: CSS `backdrop-filter` 效果移植到 Canvas
3. **字体权重**: 编号使用 `600 Semi-Bold` 增强对比度
4. **血条分段**: 低血量时显示不同颜色警告
5. **小队标识**: 在编号后添加小队图标

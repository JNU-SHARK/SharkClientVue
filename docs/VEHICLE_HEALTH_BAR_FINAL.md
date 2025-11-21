# 车辆血条系统 - 最终实现

## 🎯 设计原则

1. **数据关联**: car.onnx 检测车辆位置 + armor.onnx 检测装甲板编号
2. **样式一致**: 血条样式完全匹配顶部状态栏的超电条
3. **视觉简洁**: 车辆编号使用简单文字，血条使用斜切渐变条

## 📊 数据流程

```
服务器返回混合检测结果
{
  detections: [
    { class_name: "car", bbox: [...], confidence: 0.9 },
    { class_name: "R3", bbox: [...], confidence: 0.85, team: "red" },
    { class_name: "B7", bbox: [...], confidence: 0.92, team: "blue" },
    ...
  ]
}
    ↓
客户端关联算法 (associateVehiclesAndArmor)
    ↓
为每个 car 匹配最近的 armor
    ↓
生成 VehicleInfo 数组
[
  {
    carBbox: [x1, y1, x2, y2],
    vehicleNumber: "R3",
    confidence: 0.85,
    team: "red",
    health: 0.78
  },
  ...
]
    ↓
只绘制 car 数量的血条
```

## 🎨 视觉设计

### 血条布局

```
     R3  ████████████░░░░
     ↑         ↑
   编号      血量条
   (30px)   (140px)

   总宽度: 180px
   高度: 12px (与超电条一致)
```

### 样式规范

#### 1. 车辆编号

- **字体**: `500 13px "Microsoft YaHei", Arial, sans-serif`
- **颜色**: 队伍主色 (红方 `#FF4444`, 蓝方 `#44AAFF`)
- **对齐**: 左对齐，垂直居中
- **样式**: 纯文字，无背景

#### 2. 血量条（斜切矩形）

- **尺寸**: 140px × 12px (固定)
- **斜切角度**: -25° (与超电条一致)
- **背景**: `rgba(255, 255, 255, 0.08)`
- **边框**: `rgba(255, 255, 255, 0.1)` 1px

#### 3. 血量填充（渐变 + 发光）

**高血量 (>60%)**:

- 红方: `#ef4444` → `#f87171`
- 蓝方: `#3b82f6` → `#60a5fa`
- 中立: `#34d399` → `#10b981`

**中等血量 (30-60%)** - 橙黄色警告:

- 渐变: `#f59e0b` → `#fbbf24`
- 发光: `rgba(245, 158, 11, 0.8)` 12px 模糊

**低血量 (<30%)** - 红色危险:

- 渐变: `#dc2626` → `#f87171`
- 发光: `rgba(220, 38, 38, 0.8)` 12px 模糊

### 辅助元素

#### 定位标记（目标中心）

- 十字准星: 8px × 8px
- 中心点: 3px 半径圆点
- 颜色: 队伍主色
- 发光: 6px 模糊

#### 连接线

- 样式: 虚线 `[5, 5]`
- 宽度: 1px
- 颜色: 队伍主色
- 透明度: 50%
- 起点: 血条底部中心
- 终点: 车辆中心上方 8px

## 🔧 关键实现

### 1. 车辆-装甲板关联算法

```typescript
function associateVehiclesAndArmor(detections: Detection[]): VehicleInfo[] {
  // 分离 car 和 armor 检测
  const carDetections = detections.filter((d) => d.class_name.toLowerCase() === 'car')
  const armorDetections = detections.filter((d) => d.class_name.match(/^[RB][1-7]$/))

  const vehicles: VehicleInfo[] = []

  // 为每个 car 匹配最近的 armor
  carDetections.forEach((car) => {
    let nearestArmor: Detection | null = null
    let minDistance = Infinity

    armorDetections.forEach((armor) => {
      const distance = getBboxDistance(car.bbox, armor.bbox)
      if (distance < minDistance) {
        minDistance = distance
        nearestArmor = armor
      }
    })

    if (nearestArmor) {
      vehicles.push({
        carBbox: car.bbox,
        vehicleNumber: nearestArmor.class_name,
        confidence: nearestArmor.confidence,
        team: nearestArmor.team || 'neutral',
        health: getHealth(nearestArmor.class_name)
      })
    }
  })

  return vehicles
}
```

### 2. 血条绘制（斜切变换）

```typescript
function drawHealthBar(...) {
  // 绘制编号（纯文字）
  ctx.fillStyle = colors.primary
  ctx.font = '500 13px "Microsoft YaHei", Arial, sans-serif'
  ctx.fillText(className, x, y + height / 2)

  // 应用斜切变换 (-25°)
  ctx.save()
  ctx.transform(1, 0, Math.tan(-25 * Math.PI / 180), 1, 0, 0)

  // 绘制背景
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)'
  ctx.fillRect(barX, barY, barWidth, barHeight)

  // 绘制填充（渐变）
  const fillWidth = barWidth * health
  ctx.fillStyle = gradient
  ctx.shadowColor = glowColor
  ctx.shadowBlur = 12
  ctx.fillRect(barX, barY, fillWidth, barHeight)

  ctx.restore()
}
```

### 3. 统计数量修正

```typescript
// 只统计 car 检测数量
const carCount = result.detections.filter((d: any) => d.class_name.toLowerCase() === 'car').length
detectionStats.value.totalDetections = carCount
```

## 📐 尺寸规范

| 元素     | 宽度     | 高度 | 备注                          |
| -------- | -------- | ---- | ----------------------------- |
| 总宽度   | 180px    | 12px | 编号 + 间距 + 血条            |
| 车辆编号 | ~30px    | 12px | 根据文字自适应                |
| 编号间距 | 8px      | -    | 固定间距                      |
| 血量条   | ~140px   | 12px | 动态计算 (总宽 - 编号 - 间距) |
| 斜切偏移 | ~5px     | -    | tan(-25°) × 12px              |
| 定位标记 | 16px     | 16px | 十字准星                      |
| 中心点   | 6px 直径 | -    | 圆形                          |

## 🎯 效果对比

### 之前的设计

```
┌─────────────────────────────┐
│ R3 85% ████████████░░  78   │ ← 复杂的容器
└──────────┬──────────────────┘
           ┊
           +
```

**问题**:
❌ 显示置信度（不需要）
❌ 显示百分比数字（冗余）
❌ 样式与状态栏不一致

### 现在的设计

```
R3  ████████████░░░░
    ↑            ↑
  编号        血条（斜切）
    ┊
    +
```

**优势**:
✅ 完全匹配超电条样式
✅ 简洁的编号文字
✅ 斜切矩形 + 渐变发光
✅ 只统计车辆数量
✅ 保留虚线连接

## 🔗 相关文件

- `src/renderer/src/components/DetectionOverlay.vue` - 覆盖层组件
- `src/renderer/src/components/StatusBar.vue` - 状态栏（样式参考）
- `src/renderer/src/views/Dashboard.vue` - 统计逻辑修正
- `docs/HEALTH_BAR_REDESIGN.md` - 之前的设计文档

## 📅 更新日期

2025-01-22

## ✨ 核心特性

1. **智能关联**: 自动匹配 car 和 armor 检测结果
2. **样式统一**: 与顶部超电条完全一致的视觉风格
3. **准确统计**: 只统计 car 数量，不包含 armor
4. **动态渐变**: 根据血量自动调整颜色和发光效果
5. **保留辅助**: 虚线连接和定位标记保持可见

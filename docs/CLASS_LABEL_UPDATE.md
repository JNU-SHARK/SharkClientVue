# 检测标签显示优化

## 🎯 更新目标

优化检测框标签显示，增加队伍信息，让用户更直观地识别目标。

## ✨ 新功能

### 标签格式升级

**修改前**:

```
R3 85%
B7 92%
```

**修改后**:

```
R3 红方 85%
B7 蓝方 92%
B4 蓝方 78%
R5 红方 90%
```

### 显示逻辑

```typescript
// 基础类别名称（从服务器返回）
let label = det.class_name // 如 "R3", "B7"

// 根据 team 字段添加队伍标识
if (det.team === 'red') {
  label += ' 红方'
} else if (det.team === 'blue') {
  label += ' 蓝方'
}

// 添加置信度百分比
label += ` ${(det.confidence * 100).toFixed(0)}%`
```

## 📋 完整类别映射表

### 装甲板检测类别 (armor.onnx)

| class_id | class_name | 队伍 | 说明        | 颜色代码 |
| -------- | ---------- | ---- | ----------- | -------- |
| 0        | B1         | 蓝方 | 蓝方1号英雄 | #3399ff  |
| 1        | B2         | 蓝方 | 蓝方2号工程 | #3399ff  |
| 2        | B3         | 蓝方 | 蓝方3号步兵 | #3399ff  |
| 3        | B4         | 蓝方 | 蓝方4号步兵 | #3399ff  |
| 4        | B5         | 蓝方 | 蓝方5号步兵 | #3399ff  |
| 5        | B7         | 蓝方 | 蓝方7号哨兵 | #3399ff  |
| 6        | R1         | 红方 | 红方1号英雄 | #ff3333  |
| 7        | R2         | 红方 | 红方2号工程 | #ff3333  |
| 8        | R3         | 红方 | 红方3号步兵 | #ff3333  |
| 9        | R4         | 红方 | 红方4号步兵 | #ff3333  |
| 10       | R5         | 红方 | 红方5号步兵 | #ff3333  |
| 11       | R7         | 红方 | 红方7号哨兵 | #ff3333  |

**注意**:

- 没有 B6 和 R6（6号空中机器人在比赛中不使用装甲板检测）
- B4 和 R4 是新增的类别（第二台步兵）

### 车辆检测类别 (car.onnx)

| class_id | class_name | 说明     | 颜色代码 |
| -------- | ---------- | -------- | -------- |
| 0        | car        | 通用车辆 | #ffcc00  |

## 🎨 视觉效果

### 检测框颜色

- **红方**: `#ff3333` (亮红色)
- **蓝方**: `#3399ff` (亮蓝色)
- **中立/车辆**: `#ffcc00` (金黄色)

### 标签样式

- **字体**: Microsoft YaHei (微软雅黑) - 更好的中文显示
- **字号**: 16px 粗体
- **背景**: 使用队伍颜色作为背景
- **文字**: 白色 (#ffffff)
- **内边距**: 10px
- **阴影**: 4px 模糊，增强可读性

## 🔧 技术实现

### 修改文件

- `src/renderer/src/components/DetectionOverlay.vue`

### 关键代码

```vue
<script setup lang="ts">
// 类型定义
export interface Detection {
  bbox: [number, number, number, number]
  class_id?: number
  class_name: string // 如 "R3", "B7"
  confidence: number
  team?: string // "red" | "blue" | "neutral"
}

// 绘制标签逻辑
function drawDetections() {
  // ... 绘制检测框 ...

  // 构建标签文本
  let label = det.class_name
  if (det.team === 'red') {
    label += ' 红方'
  } else if (det.team === 'blue') {
    label += ' 蓝方'
  }
  label += ` ${(det.confidence * 100).toFixed(0)}%`

  // 绘制标签背景和文字
  ctx.font = 'bold 16px "Microsoft YaHei", Arial, sans-serif'
  // ... 渲染逻辑 ...
}
</script>
```

## 📊 数据流程

```
服务器检测 (Server.py)
    ↓
返回 JSON
{
  "class_id": 8,
  "class_name": "R3",
  "confidence": 0.85,
  "team": "red",
  "bbox": [100, 200, 300, 400]
}
    ↓
客户端接收 (Dashboard.vue)
    ↓
传递给覆盖层 (DetectionOverlay.vue)
    ↓
渲染标签: "R3 红方 85%"
```

## 🧪 测试场景

### 测试用例 1: 红方机器人

- **输入**: `{class_name: "R3", team: "red", confidence: 0.85}`
- **预期标签**: "R3 红方 85%"
- **预期颜色**: 红色边框 (#ff3333)

### 测试用例 2: 蓝方机器人

- **输入**: `{class_name: "B7", team: "blue", confidence: 0.92}`
- **预期标签**: "B7 蓝方 92%"
- **预期颜色**: 蓝色边框 (#3399ff)

### 测试用例 3: 多目标场景

- 同时显示 R3、R5、B3、B7
- 每个目标显示正确的队伍标识
- 颜色区分明显

## 💡 用户体验改进

### 优势

1. **一目了然**: 无需记忆 R/B 前缀含义，直接显示"红方"/"蓝方"
2. **视觉层次**: 颜色 + 文字双重提示
3. **中文友好**: 使用微软雅黑字体，中文显示更清晰
4. **信息完整**: 类别 + 队伍 + 置信度 一次展示

### 兼容性

- ✅ 支持旧数据格式（无 team 字段时只显示类别名称）
- ✅ 支持未来扩展（如添加其他队伍类型）
- ✅ 向后兼容（不影响现有 API）

## 📅 更新日期

2025-01-22

## 🔗 相关文档

- [检测集成文档](DETECTION_INTEGRATION.md)
- [类别映射修复](../SharkVisionLiteServer/CLASS_MAPPING_FIX.md)
- [项目结构](PROJECT_STRUCTURE.md)

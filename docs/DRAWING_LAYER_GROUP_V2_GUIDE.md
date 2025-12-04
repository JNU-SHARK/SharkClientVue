# DrawingLayer 绘图层组操作完整指南 v2.0

## 🎯 功能概述

SharkClient 的 DrawingLayer 组件提供了强大的图形分组和批量操作功能，支持：

- **框选多选**：拖动矩形框选择多个元素
- **Ctrl 多选**：按住 Ctrl 键点击单个元素进行多选
- **组管理**：通过右键菜单合并/解散图形组
- **组拖动**：整体移动组内所有元素，保持相对位置
- **组缩放**：调整组的整体尺寸，组内元素同步缩放并保持相对位置
- **模板加载**：右键菜单加载的预设图形自动成组

## 📝 使用场景

### 1. 快速创建静态图形组（模板加载）

**操作步骤**：

1. 进入绘图模式（Dashboard 空白处右键 → "进入绘图模式"）
2. 空白处右键 → "放置组件"
3. 选择类别（基础/动态/固定）和具体模板
4. 模板加载后**自动成组**并高亮显示（橙色边框）
5. 点击组内任意元素即可拖动整个组

**视觉反馈**：

- 组内所有元素显示橙色高亮边框
- 组外显示虚线橙色边界框
- 边界框四角有白色调整手柄

### 2. Ctrl 多选操作

**操作步骤**：

1. 切换到选择工具（👆 按钮）
2. 按住 **Ctrl** 键
3. 依次点击要选择的元素
4. 松开 Ctrl 后可拖动所有选中元素

**视觉反馈**：

- 选中元素显示青绿色虚线边框（#00ffaa）
- 支持 Ctrl + 点击已选中元素取消选择

### 3. 框选多选

**操作步骤**：

1. 切换到选择工具（👆 按钮）
2. 在空白处按住鼠标左键拖动
3. 绘制选择矩形框
4. 松开鼠标，框内所有元素被选中

**视觉反馈**：

- 拖动时显示蓝色虚线选择框
- 选中元素显示青绿色虚线边框
- 支持在已有选择的基础上继续框选（追加模式）

### 4. 右键菜单操作

**合并为组**：

1. 使用 Ctrl 多选或框选选中多个元素
2. 右键点击任一选中元素
3. 选择 "🔗 合并为组"
4. 选中元素合并为一个组（分配统一 groupId）

**解散组**：

1. 选中包含组的元素（单选/多选/组选择）
2. 右键点击
3. 选择 "💔 解散组"（仅当选中元素包含组时显示）
4. 移除所有选中元素的 groupId

### 5. 组尺寸调整（保持相对位置）

**操作步骤**：

1. 点击组内任意元素选中整个组
2. 拖动边界框**四角**的白色调整手柄
3. 组内所有元素同步缩放，保持相对位置关系

**技术实现**：

```typescript
// 计算缩放比例
const scaleX = newW / origBounds.w
const scaleY = newH / origBounds.h

// 保持相对位置
const relX = (init.rect.x - origBounds.x) / origBounds.w
const relY = (init.rect.y - origBounds.y) / origBounds.h

action.rect.x = newX + relX * newW
action.rect.y = newY + relY * newH
action.rect.w = relW * newW
action.rect.h = relH * newH
```

**支持的元素类型**：

- ✅ 矩形：位置和尺寸同步缩放
- ✅ 圆形：圆心位置和半径同步缩放
- ✅ 直线：两个端点同步缩放
- ✅ 文本：位置和字体大小同步缩放

## ⌨️ 快捷键

| 快捷键          | 功能              | 适用范围       |
| --------------- | ----------------- | -------------- |
| **Ctrl + 点击** | 多选/取消选择元素 | 选择工具激活时 |
| **ESC**         | 取消所有选择      | 任何时候       |
| **Delete**      | 删除选中的元素/组 | 有选择时       |
| **鼠标拖动**    | 框选多个元素      | 空白处拖动     |
| **右键**        | 显示上下文菜单    | 选中元素时     |

## 🎨 视觉反馈系统

### 选择状态颜色编码

1. **单个元素选中**：蓝色边框 + 白色调整手柄（#00aaff）
2. **Ctrl 多选元素**：青绿色虚线边框（#00ffaa）
3. **组选择**：橙色边框 + 虚线边界框 + 四角手柄（#ff9900）
4. **框选拖动**：蓝色虚线矩形（#00aaff）

### 调整手柄类型

- **单元素手柄**：蓝色边框 + 白色方块（8x8 px）
  - 矩形：四角手柄（tl, tr, bl, br）
  - 圆形：右侧手柄（r）
  - 直线：两端手柄（p1, p2）

- **组边界手柄**：橙色边框 + 白色方块（10x10 px）
  - 四角手柄用于整体缩放（group-tl, group-tr, group-bl, group-br）

## 🔧 技术实现细节

### 状态管理

```typescript
// 单个元素选择
const selectedActionIndex = ref<number>(-1)

// 组选择
const selectedGroupId = ref<string | null>(null)

// Ctrl 多选集合
const selectedIndices = ref<Set<number>>(new Set())

// 右键菜单
const showContextMenu = ref(false)
const contextMenuPos = ref({ x: 0, y: 0 })
const hasGroupInSelection = ref(false)
```

### 拖动手柄类型

```typescript
dragHandle.value 可能的值：
- 'move'          // 单元素拖动
- 'group-move'    // 组整体拖动
- 'multi-move'    // 多选元素拖动
- 'group-tl/tr/bl/br' // 组四角缩放
- 'tl/tr/bl/br'   // 单元素四角调整
- 'r'             // 圆形半径调整
- 'p1/p2'         // 直线端点调整
```

### 组边界计算

```typescript
const getGroupBounds = (groupId: string) => {
  const groupActions = history.value.filter((a) => a.groupId === groupId)
  let minX = Infinity,
    minY = Infinity
  let maxX = -Infinity,
    maxY = -Infinity

  // 遍历所有元素计算包围盒
  groupActions.forEach((action) => {
    // 根据 type 更新 minX, maxX, minY, maxY
  })

  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
}
```

### 右键菜单逻辑

```typescript
// 点击选中元素时显示菜单
if (clickedSelection) {
  // 检查是否包含组
  hasGroupInSelection.value = /* 检测逻辑 */ contextMenuPos.value = { x: e.clientX, y: e.clientY }
  showContextMenu.value = true
}

// 全局点击关闭菜单
window.addEventListener('click', () => {
  showContextMenu.value = false
})
```

## 🚨 常见问题

### Q: 为什么模板加载后无法单独移动其中一个元素？

**A**: 模板加载时所有元素自动分配了相同的 `groupId`，必须作为整体操作。如需单独编辑，请右键选择"解散组"。

### Q: Ctrl 多选时如何取消选择某个元素？

**A**: 按住 Ctrl 键再次点击已选中的元素即可取消选择。

### Q: 组缩放后文本大小异常怎么办？

**A**: 文本大小会根据缩放比例 `Math.min(scaleX, scaleY)` 自动调整。如果比例过大/过小，建议先解散组，单独调整文本后重新合并。

### Q: 框选时如何追加选择而不是替换？

**A**: 框选默认为追加模式。如果已有选择，新框选的元素会添加到现有选择集合中。要清空选择，按 ESC 键。

### Q: 组拖动和组缩放有什么区别？

**A**:

- **组拖动**：点击组内任意元素拖动，所有元素平移相同距离（dx, dy）
- **组缩放**：拖动边界框四角手柄，所有元素按比例缩放并保持相对位置

## 📚 相关文档

- [HUD 面板系统指南](./PANEL_WIDGET_SYSTEM_GUIDE.md)
- [组件上下文菜单指南](./WIDGET_CONTEXT_MENU_GUIDE.md)
- [项目快速开始](./QUICKSTART.md)

---

**最后更新**: 2025-12-01  
**版本**: v2.0 - 全新多选和组管理系统

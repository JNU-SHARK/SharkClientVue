# 组件右键菜单使用指南

## 功能概述

在 HUD 窗口内添加组件后，选中组件并右键点击可以呼出组件菜单，提供以下功能：

1. **修改当前组件样式** - 切换到其他样式（限同类型）
2. **重命名当前组件** - 自定义组件显示名称
3. **绑定 MQTT 数据** - 将组件绑定到 MQTT 数据源（仅动态组件）
4. **删除组件** - 从窗口中移除组件

## 组件类型说明

### 动态组件

具有数据变化能力的组件，支持 MQTT 数据绑定：

- **基础数据条** (DataBar) - 显示进度条、能量值等
- **基础环形图** (DataRing) - 环形进度显示
- **数字展示** (DataNumber) - 大号数字显示

### 静态组件

仅显示静态内容的组件，不支持 MQTT 绑定：

- **文本标签** (DataText) - 普通文本显示

## 使用方法

### 1. 修改组件样式

**限制规则**：

- 动态组件只能切换为其他动态组件
- 静态组件只能切换为其他静态组件
- 切换时会重置为新样式的默认属性

**操作步骤**：

1. 右键点击已选中的组件
2. 鼠标悬停在"修改组件样式"菜单项上
3. 在子菜单中选择新样式
4. 组件会立即切换并重置属性

### 2. 重命名组件

**功能**：为组件设置自定义名称（用于后续的数据绑定和管理）

**操作步骤**：

1. 右键点击已选中的组件
2. 点击"重命名组件"
3. 在弹出的对话框中输入新名称
4. 点击确定保存

### 3. 绑定 MQTT 数据（仅动态组件）

**功能**：将组件的 `value` 属性绑定到 MQTT 数据源

**MQTT 路径格式**：

```
robot.health          // 机器人血量
robot.ammo           // 弹药数量
chassis.speed        // 底盘速度
gimbal.temperature   // 云台温度
```

**操作步骤**：

1. 右键点击已选中的动态组件
2. 点击"绑定 MQTT 数据"菜单项
3. 输入 MQTT 数据路径（例如：`robot.health`）
4. 点击确定完成绑定

**注意事项**：

- 静态组件（DataText）不显示此菜单项
- 绑定后组件会自动从 MQTT 数据源更新数值
- 清空路径可以取消绑定

### 4. 删除组件

**操作步骤**：

1. 右键点击已选中的组件
2. 点击"删除组件"（红色文本）
3. 组件将从窗口中移除

**快捷方式**：

- 也可以点击选中组件右上角的 `×` 按钮删除

## 技术实现

### 组件数据结构

```typescript
interface WidgetInstance {
  id: string              // 唯一标识符
  styleId: string         // 样式 ID
  position: { x, y }      // 位置坐标
  size: { width, height } // 尺寸大小
  props: Record<...>      // 组件属性
  zIndex: number          // 层级
  name?: string           // 自定义名称
  mqttBinding?: string    // MQTT 绑定路径
}
```

### 动态/静态分类逻辑

```typescript
// 动态组件：包含 value 属性，可接收数据更新
const dynamicComponents = ['DataBar', 'DataRing', 'DataNumber']

// 静态组件：仅显示固定内容
const staticComponents = ['DataText']

// 判断逻辑
const isDynamic = dynamicComponents.includes(currentStyle.component)
```

### 样式切换机制

```typescript
// 1. 检查新样式是否与当前样式同类型
const currentIsDynamic = ['DataBar', 'DataRing', 'DataNumber'].includes(currentStyle.component)
const newStyleIsDynamic = ['DataBar', 'DataRing', 'DataNumber'].includes(newStyle.component)

if (currentIsDynamic !== newStyleIsDynamic) {
  // 不允许跨类型切换
  return
}

// 2. 更新样式 ID 和属性
widget.styleId = newStyleId
widget.props = { ...newStyle.defaultProps }
widget.size = { ...newStyle.defaultSize }
```

## 后续扩展

### MQTT 数据绑定实现（待开发）

```typescript
// 监听 MQTT 数据变化
watch(
  () => mqttStore.getData(widget.mqttBinding),
  (newValue) => {
    if (widget.mqttBinding && newValue !== undefined) {
      widget.props.value = newValue
    }
  }
)
```

### 批量操作（未来功能）

- 多选组件同时修改样式
- 批量绑定 MQTT 数据
- 组件分组管理

### 属性面板（未来功能）

- 可视化编辑组件属性（颜色、大小、单位等）
- 实时预览属性变化
- 保存/加载预设配置

## 相关文件

- **组件菜单**: `src/renderer/src/components/WidgetContextMenu.vue`
- **容器组件**: `src/renderer/src/components/PanelWidgetContainer.vue`
- **样式定义**: `src/renderer/src/store/modules/widget-styles.ts`
- **样式组件**: `src/renderer/src/components/Shared/Styles/`

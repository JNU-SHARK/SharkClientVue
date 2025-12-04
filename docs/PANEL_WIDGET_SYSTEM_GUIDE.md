# 窗口内组件系统使用指南

## 系统概述

新的组件系统将 **绘图层** 和 **窗口内组件** 完全分离：

1. **绘图层 (DrawingLayer)**: 用于绘制固定图形（准星、边框等），可保存为预设并整体拖动
2. **窗口内组件 (PanelWidgetContainer)**: 在HUD面板内放置数据展示组件（DataBar、DataNumber等）

## 架构设计

### 核心组件

#### 1. PanelWidgetContainer.vue

窗口内组件的容器，负责管理面板内的所有数据展示组件。

**功能特性：**

- 添加/删除组件
- 拖拽移动组件
- 调整组件大小
- 更新组件属性
- 编辑模式切换

**暴露的方法：**

```typescript67
defineExpose({
  addWidget(styleId: string, position?: { x: number; y: number }): void
  deleteWidget(widgetId: string): void
  updateWidgetProp(widgetId: string, propName: string, value: unknown): void
  getWidgets(): WidgetInstance[]
  clearWidgets(): void
})
```

#### 2. widget-styles.ts

组件样式库管理，定义了所有可用的数据展示组件类型。

**内置组件样式：**

- `data-bar-basic`: 基础数据条
- `data-ring-basic`: 基础环形图
- `data-number-basic`: 数字展示
- `data-text-basic`: 文本标签

#### 3. 数据展示组件

位于 `components/Shared/Styles/` 目录：

- `DataBar.vue`: 线性进度条
- `DataRing.vue`: 环形进度图
- `DataNumber.vue`: 大号数字显示
- `DataText.vue`: 文本标签

## 使用方法

### 1. 在HudPanel中集成PanelWidgetContainer

```vue
<template>
  <HudPanel
    title="自定义面板"
    :initial-style="{ top: '100px', left: '100px', width: '300px', height: '400px' }"
    @panel-context-menu="handlePanelContextMenu"
  >
    <PanelWidgetContainer
      ref="containerRef"
      :panel-id="'custom-panel'"
      :editable="isEditMode"
      @widget-selected="handleWidgetSelected"
      @widget-deleted="handleWidgetDeleted"
    />
  </HudPanel>
</template>

<script setup>
import { ref } from 'vue'
import HudPanel from './components/HudPanel.vue'
import PanelWidgetContainer from './components/PanelWidgetContainer.vue'

const containerRef = ref(null)
const isEditMode = ref(false)

// 添加组件
const addWidget = (styleId) => {
  containerRef.value?.addWidget(styleId)
}
</script>
```

### 2. 通过右键菜单添加组件

在HudPanel的标题栏右键 → "增加模块组件" → 选择组件样式

### 3. 管理面板组件容器引用

```typescript
// Dashboard.vue
const panelContainerRefs = ref<Record<string, InstanceType<typeof PanelWidgetContainer> | null>>({})

// 修改handleCreateWidget
const handleCreateWidget = (payload: { panelName: string; styleId: string }): void => {
  const containerRef = panelContainerRefs.value[payload.panelName]
  if (containerRef) {
    containerRef.addWidget(payload.styleId)
  }
}

// 在模板中绑定ref
<PanelWidgetContainer
  :ref="(el) => panelContainerRefs[panelName] = el"
  :panel-id="panelName"
/>
```

### 4. 编辑模式

```typescript
// 切换编辑模式（允许拖动组件）
const isEditMode = ref(false)

// 在PanelWidgetContainer中传入
<PanelWidgetContainer
  :editable="isEditMode"
/>
```

## 右键菜单集成

### HudContextMenu 修改

```vue
<!-- 面板右键菜单 -->
<div class="menu-item has-submenu" @mouseenter="handleSubmenuEnter('add-component')">
  <span class="item-name">增加模块组件</span>
  <span class="item-arrow">▶</span>

  <div v-if="activeSubmenu === 'add-component'" class="submenu">
    <div class="menu-header">选择组件样式</div>
    <div
      v-for="style in widgetStylesStore.styles"
      :key="style.id"
      class="menu-item"
      @click="handleAction('create-widget', { panelName: target, styleId: style.id })"
    >
      <span class="item-name">{{ style.name }}</span>
      <span class="item-desc">{{ style.description }}</span>
    </div>
  </div>
</div>
```

## 数据绑定

### 静态数据

```vue
<DataBar :value="75" :max="100" label="Energy" color="#3b82f6" />
```

### 动态数据（MQTT/UDP）

```typescript
// 从store或props获取实时数据
const energyValue = computed(() => mqttStore.robotData.energy)

// 更新组件属性
containerRef.value?.updateWidgetProp(widgetId, 'value', energyValue.value)
```

## 绘图层 vs 窗口内组件

| 特性     | 绘图层 (DrawingLayer)    | 窗口内组件 (PanelWidgetContainer) |
| -------- | ------------------------ | --------------------------------- |
| 用途     | 固定图形（准星、边框）   | 动态数据展示                      |
| 位置     | 全局覆盖视频画面         | HUD面板内部                       |
| 交互     | 绘制、编辑、保存配置     | 添加、拖动、配置组件              |
| 数据绑定 | 无                       | 支持                              |
| 样式库   | XML预设                  | widget-styles.ts                  |
| 文件位置 | resources/CustomElement/ | components/Shared/Styles/         |

## 完整示例

```vue
<!-- Dashboard.vue -->
<template>
  <div class="dashboard">
    <!-- 车辆姿态面板（使用窗口内组件） -->
    <HudPanel
      v-if="panelVisibility['车辆姿态']"
      title="车辆姿态"
      :initial-style="{ bottom: '26px', left: '28px', width: '220px', height: '280px' }"
      @panel-context-menu="handlePanelContextMenu"
    >
      <PanelWidgetContainer
        :ref="(el) => (panelContainerRefs['车辆姿态'] = el)"
        :panel-id="'vehicle-attitude'"
        :editable="isHudInteractive"
        @widget-selected="(id) => console.log('Selected:', id)"
      />
    </HudPanel>

    <!-- 绘图层（全局固定图形） -->
    <DrawingLayer
      ref="drawingLayerRef"
      :visible="isDrawingMode"
      :video-size="videoSize"
      @close="isDrawingMode = false"
    />

    <!-- 右键菜单 -->
    <HudContextMenu
      :visible="contextMenu.visible"
      :x="contextMenu.x"
      :y="contextMenu.y"
      :type="contextMenu.type"
      :target="contextMenu.target"
      @create-widget="handleCreateWidget"
      @place-graphic-template="handlePlaceGraphicTemplate"
    />
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import HudPanel from './components/HudPanel.vue'
import PanelWidgetContainer from './components/PanelWidgetContainer.vue'
import DrawingLayer from './components/DrawingLayer.vue'
import HudContextMenu from './components/HudContextMenu.vue'

// 面板容器引用
const panelContainerRefs = ref<Record<string, any>>({})
const drawingLayerRef = ref(null)

// 添加窗口内组件
const handleCreateWidget = (payload: { panelName: string; styleId: string }) => {
  const container = panelContainerRefs.value[payload.panelName]
  if (container) {
    container.addWidget(payload.styleId)
  }
}

// 放置绘图层图形模板
const handlePlaceGraphicTemplate = (payload: { template: { content: string } }) => {
  if (drawingLayerRef.value) {
    drawingLayerRef.value.loadTemplateFromXML(payload.template.content)
  }
}
</script>
```

## 扩展组件样式

在 `widget-styles.ts` 中添加新的组件样式：

```typescript
widgetStylesStore.registerStyle({
  id: 'custom-gauge',
  name: '自定义仪表盘',
  component: 'CustomGauge', // 对应组件名称
  description: '自定义的仪表盘显示',
  defaultSize: { width: 150, height: 150 },
  props: [
    { name: 'value', type: 'number', label: '数值', default: 0 },
    { name: 'min', type: 'number', label: '最小值', default: 0 },
    { name: 'max', type: 'number', label: '最大值', default: 100 }
  ]
})
```

然后创建对应的Vue组件 `components/Shared/Styles/CustomGauge.vue`。

## 下一步工作

- [ ] 实现组件属性面板
- [ ] 支持组件大小调整
- [ ] 实现组件配置的保存/加载
- [ ] 添加更多内置组件样式
- [ ] 实现组件数据绑定配置UI

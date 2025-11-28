# 全局状态徽章使用指南

## 概述

项目已在 `src/renderer/src/assets/base.css` 中定义全局状态徽章样式，所有组件都可以直接使用。

## 基础用法

```vue
<span class="status-badge status-active">运行中</span>
```

## 可用状态类

### 1. `.status-active` / `.status-success` - 激活/成功状态

- **颜色**: 绿色 (#22c55e)
- **用途**: 正常运行、操作成功、连接正常
- **示例**:
  ```vue
  <span class="status-badge status-active">已连接</span>
  <span class="status-badge status-success">服务器已启动</span>
  ```

### 2. `.status-idle` - 空闲状态

- **颜色**: 灰色 (#94a3b8)
- **用途**: 未激活、待机、未连接
- **示例**:
  ```vue
  <span class="status-badge status-idle">未连接</span>
  ```

### 3. `.status-error` - 错误状态

- **颜色**: 红色 (#ef4444)
- **用途**: 错误、失败、异常
- **示例**:
  ```vue
  <span class="status-badge status-error">连接失败</span>
  ```

### 4. `.status-warning` - 警告状态

- **颜色**: 黄色 (#fbbf24)
- **用途**: 警告、需要注意的信息
- **示例**:
  ```vue
  <span class="status-badge status-warning">请输入路径</span>
  ```

### 5. `.status-loading` - 加载中状态

- **颜色**: 蓝色 (#3b82f6)
- **特性**: 自带脉冲动画（需配合 `.status-badge-with-dot` 使用）
- **用途**: 正在处理、加载中
- **示例**:
  ```vue
  <span class="status-badge status-badge-with-dot status-loading">正在启动...</span>
  ```

## 高级用法

### 添加状态指示灯

在徽章前添加圆点指示灯，使用 `.status-badge-with-dot` 类：

```vue
<span class="status-badge status-badge-with-dot status-active">
  运行中
</span>
```

### 动态状态绑定

```vue
<template>
  <span class="status-badge status-badge-with-dot" :class="statusClass">
    {{ statusText }}
  </span>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'

const status = ref<'idle' | 'loading' | 'success' | 'error'>('idle')

const statusClass = computed(() => {
  switch (status.value) {
    case 'loading':
      return 'status-loading'
    case 'success':
      return 'status-success'
    case 'error':
      return 'status-error'
    default:
      return 'status-idle'
  }
})

const statusText = computed(() => {
  switch (status.value) {
    case 'loading':
      return '正在处理...'
    case 'success':
      return '处理成功'
    case 'error':
      return '处理失败'
    default:
      return '未开始'
  }
})
</script>
```

## 实际应用示例

### Settings.vue - 服务器状态

```vue
<div class="server-control-row">
  <button class="server-btn" @click="handleStartPythonServer">启动服务器</button>
  <span
    v-if="serverStatus"
    class="status-badge status-badge-with-dot"
    :class="serverStatusClass"
  >
    {{ serverStatus }}
  </span>
</div>

<script setup lang="ts">
const serverStatusClass = computed(() => {
  const status = serverStatus.value
  if (status.includes('已启动')) return 'status-success'
  if (status.includes('正在启动')) return 'status-loading'
  if (status.includes('失败') || status.includes('错误')) return 'status-error'
  return 'status-warning'
})
</script>
```

### Dashboard.vue - 模块状态

```vue
<div class="status-row">
  <span>相机:</span>
  <span class="status-badge" :class="cameraStatusClass">{{ cameraStatus }}</span>
</div>

<script setup lang="ts">
const cameraStatusClass = computed(() => {
  const status = cameraStatus.value
  if (status.includes('WebRTC') || status.includes('播放中')) return 'status-active'
  if (status.includes('未连接')) return 'status-idle'
  if (status.includes('错误') || status.includes('失败')) return 'status-error'
  return 'status-warning'
})
</script>
```

## 样式自定义

如需在特定组件中微调徽章样式，可以覆盖局部样式：

```vue
<style scoped>
/* 调整徽章大小 */
.status-badge {
  padding: 6px 12px;
  font-size: 14px;
}

/* 调整指示灯大小 */
.status-badge-with-dot::before {
  width: 10px;
  height: 10px;
}
</style>
```

## 注意事项

1. **全局可用**: 所有组件都可以直接使用，无需额外导入
2. **脉冲动画**: 仅 `.status-loading` 配合 `.status-badge-with-dot` 时有动画效果
3. **响应式**: 使用 Vue 的 `computed` 和 `:class` 绑定实现动态状态切换
4. **语义化**: 选择最符合实际场景的状态类，提升用户体验

## 颜色参考

| 状态           | 背景色                    | 文字色  | 边框色                   | RGB 值 |
| -------------- | ------------------------- | ------- | ------------------------ | ------ |
| Success/Active | rgba(34, 197, 94, 0.15)   | #22c55e | rgba(34, 197, 94, 0.3)   | 绿色   |
| Idle           | rgba(148, 163, 184, 0.15) | #94a3b8 | rgba(148, 163, 184, 0.3) | 灰色   |
| Error          | rgba(239, 68, 68, 0.15)   | #ef4444 | rgba(239, 68, 68, 0.3)   | 红色   |
| Warning        | rgba(251, 191, 36, 0.15)  | #fbbf24 | rgba(251, 191, 36, 0.3)  | 黄色   |
| Loading        | rgba(59, 130, 246, 0.15)  | #3b82f6 | rgba(59, 130, 246, 0.3)  | 蓝色   |

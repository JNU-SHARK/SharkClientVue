# 低血量屏幕渐晕效果指南

## 功能概述

类似《使命召唤》（Call of Duty）的低血量视觉反馈系统，当机器人血量降低时，屏幕边缘会出现红色渐晕效果，提醒操作员注意危险。

## 视觉效果

### 血量阈值

- **血量 > 50%**: 无效果，屏幕正常
- **血量 25%-50%**: 轻微红色渐晕，不透明度 0-0.3
- **血量 < 25%**: 强烈红色渐晕，不透明度 0.3-0.6，并伴有脉搏动画

### 渐晕样式

- **径向渐变**: 从屏幕中心透明到边缘深红色
- **颜色**: 深红色 (`rgb(139, 0, 0)`)
- **动画**: 血量 < 25% 时触发脉搏效果（1.5秒周期）

## 技术实现

### 数据来源

血量数据来自 **MQTT Data Store** (`src/renderer/src/store/modules/mqtt_data.ts`)：

```typescript
// 根据选择的队伍获取机器人列表
const team = selectedTeam || 'red'
const robotList = team === 'red' 
  ? mqttDataStore.redRobotList 
  : mqttDataStore.blueRobotList

// 计算血量百分比
const robot = robotList[0]
const healthPercent = (robot.currentHealth / robot.maxHealth) * 100
```

### 计算逻辑

#### 1. 血量百分比 (`currentRobotHealthPercentage`)

```typescript
const currentRobotHealthPercentage = computed(() => {
  const team = selectedTeam || 'red'
  const robotList = team === 'red' ? mqttDataStore.redRobotList : mqttDataStore.blueRobotList
  
  if (robotList.length === 0) {
    return 100  // 无数据时返回满血，避免误触发
  }
  
  const robot = robotList[0]
  if (!robot || robot.maxHealth <= 0) {
    return 100
  }
  
  return (robot.currentHealth / robot.maxHealth) * 100
})
```

#### 2. 渐晕不透明度 (`lowHealthVignetteOpacity`)

```typescript
const lowHealthVignetteOpacity = computed(() => {
  const healthPercent = currentRobotHealthPercentage.value
  
  if (healthPercent >= 50) {
    return 0  // 无渐晕
  } else if (healthPercent >= 25) {
    // 25-50% 血量：线性插值 0 -> 0.3
    return (50 - healthPercent) / 25 * 0.3
  } else {
    // 0-25% 血量：线性插值 0.3 -> 0.6
    return 0.3 + (25 - healthPercent) / 25 * 0.3
  }
})
```

#### 3. 临界状态判断 (`isLowHealthCritical`)

```typescript
const isLowHealthCritical = computed(() => currentRobotHealthPercentage.value < 25)
```

### 模板结构

```vue
<main class="video-stream-area">
  <video ref="videoEl" class="video-stream" autoplay playsinline muted></video>

  <!-- 低血量屏幕红色渐晕效果 -->
  <Transition name="fade">
    <div 
      v-if="lowHealthVignetteOpacity > 0"
      class="low-health-vignette"
      :class="{ critical: isLowHealthCritical }"
      :style="{ 
        '--vignette-opacity': lowHealthVignetteOpacity 
      }"
      aria-label="低血量警告"
    ></div>
  </Transition>
</main>
```

### CSS 样式

```css
.low-health-vignette {
  position: absolute;
  inset: 0;
  z-index: 5;
  pointer-events: none;
  /* 径向渐变：从透明中心到红色边缘 */
  background: radial-gradient(
    ellipse at center,
    transparent 20%,
    rgba(139, 0, 0, calc(var(--vignette-opacity) * 0.4)) 50%,
    rgba(139, 0, 0, calc(var(--vignette-opacity) * 0.8)) 80%,
    rgba(139, 0, 0, var(--vignette-opacity)) 100%
  );
  transition: opacity 0.5s ease-in-out;
  transform: translateZ(0);  /* GPU 加速 */
  will-change: opacity;
}

/* 低血量临界状态 (< 25%)：添加脉搏动画 */
.low-health-vignette.critical {
  animation: health-pulse 1.5s ease-in-out infinite;
}

@keyframes health-pulse {
  0%, 100% {
    opacity: 0.9;
  }
  50% {
    opacity: 1;
  }
}
```

## 性能优化

1. **GPU 加速**: 使用 `transform: translateZ(0)` 和 `will-change: opacity`
2. **条件渲染**: 仅在血量 < 50% 时渲染覆盖层（`v-if="lowHealthVignetteOpacity > 0"`）
3. **平滑过渡**: `transition: opacity 0.5s ease-in-out` 避免突兀的变化
4. **计算缓存**: 使用 Vue 3 `computed` 自动缓存计算结果

## 未来改进

- [ ] **精确匹配机器人**: 根据 `selectedRobot` 匹配具体机器人类型，而非使用列表第一个
- [ ] **自定义阈值**: 允许用户在设置中调整血量阈值（50% / 25%）
- [ ] **颜色自定义**: 支持根据队伍颜色（红/蓝）调整渐晕色调
- [ ] **音效提示**: 血量临界时播放心跳音效
- [ ] **多级警告**: 增加更多血量区间（75%、10% 等）

## 测试建议

### 手动测试

1. **启动应用**: `npm run dev`
2. **连接 MQTT**: 配置 MQTT Broker 地址并连接
3. **模拟血量变化**: 
   - 通过 MQTT 发布 `RobotDynamicStatus` 消息
   - 修改 `currentHealth` 字段（例如：600 → 300 → 100 → 50）
4. **观察效果**:
   - 血量 > 300 (50%): 无渐晕
   - 血量 150-300 (25-50%): 轻微红色渐晕
   - 血量 < 150 (25%): 强烈渐晕 + 脉搏动画

### 开发调试

临时修改血量百分比用于测试：

```typescript
// 临时测试：固定返回 20% 血量
const currentRobotHealthPercentage = computed(() => {
  return 20  // 强制触发临界状态
})
```

## 相关文件

- **主组件**: `src/renderer/src/views/Dashboard.vue`
- **数据源**: `src/renderer/src/store/modules/mqtt_data.ts`
- **协议定义**: `src/renderer/src/utils/mqtt_protocol.ts`
- **本文档**: `docs/LOW_HEALTH_VIGNETTE_GUIDE.md`

## 参考资料

- [RoboMaster 2026 协议 V1.0.0](../src/main/proto/messages.proto)
- [MQTT Data Store 迁移指南](./MQTT_STORE_MIGRATION_GUIDE.md)
- [Dashboard 组件架构](./builder/PROJECT_STRUCTURE.md)

<template>
  <div class="module-status-panel">
    <div class="module-grid">
      <div
        v-for="(item, index) in statusItems"
        :key="index"
        class="module-item"
        :class="{ active: item.status === 1, error: item.status === 0 }"
      >
        <div class="status-indicator"></div>
        <span class="module-name">{{ item.label }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { RobotModuleStatus } from '../../../utils/mqtt_protocol'

interface Props {
  moduleStatus?: RobotModuleStatus | null
}

const props = withDefaults(defineProps<Props>(), {
  moduleStatus: null
})

const statusItems = computed(() => {
  const s = props.moduleStatus
  // 默认全红(0)
  const defaultStatus = 0
  
  if (!s) {
    // 如果没有数据，显示默认列表（全红）
    return [
      { label: '主控', status: defaultStatus },
      { label: '电源管理', status: defaultStatus },
      { label: '图传', status: defaultStatus },
      { label: 'RFID', status: defaultStatus },
      { label: 'UWB', status: defaultStatus },
      { label: '装甲板', status: defaultStatus },
      { label: '小弹丸', status: defaultStatus },
      { label: '大弹丸', status: defaultStatus },
      { label: '超级电容', status: defaultStatus },
      { label: '灯条', status: defaultStatus }
    ]
  }

  return [
    { label: '主控', status: s.mainController },
    { label: '电源管理', status: s.powerManager },
    { label: '图传', status: s.videoTransmission },
    { label: 'RFID', status: s.rfid },
    { label: 'UWB', status: s.uwb },
    { label: '装甲板', status: s.armor },
    { label: '小弹丸', status: s.smallShooter },
    { label: '大弹丸', status: s.bigShooter },
    { label: '超级电容', status: s.capacitor },
    { label: '灯条', status: s.lightStrip }
  ]
})
</script>

<style scoped>
.module-status-panel {
  margin-top: 8px;
  padding: 4px 8px;
  background: rgba(0, 0, 0, 0.4);
  border-radius: 4px;
  /* 底部红色边框效果 */
  border-bottom: 2px solid #ef4444;
  /* 左右渐变消失效果 - 可选 */
  mask-image: linear-gradient(to right, transparent, black 10%, black 90%, transparent);
  -webkit-mask-image: linear-gradient(to right, transparent, black 5%, black 95%, transparent);
}

.module-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  justify-content: center;
}

.module-item {
  display: flex;
  align-items: center;
  gap: 6px;
}

.status-indicator {
  width: 4px;
  height: 12px;
  background-color: #ef4444; /* 默认红色 */
  transform: skewX(-20deg);
  box-shadow: 0 0 4px rgba(239, 68, 68, 0.5);
}

.module-item.active .status-indicator {
  background-color: #84cc16; /* 绿色 */
  box-shadow: 0 0 4px rgba(132, 204, 22, 0.5);
}

.module-name {
  font-size: 12px;
  color: #e2e8f0;
  font-weight: 500;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.8);
}
</style>

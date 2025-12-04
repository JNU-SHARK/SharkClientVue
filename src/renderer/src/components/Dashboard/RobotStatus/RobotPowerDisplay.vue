<template>
  <div class="power-display-wrapper">
    <div class="power-bar-container">
      <!-- 功率条背景 -->
      <div class="power-track">
        <div class="power-fill" :style="{ width: powerPercent + '%' }"></div>
      </div>
      
      <!-- 数值显示 -->
      <div class="power-text">
        {{ currentPower.toFixed(1) }} W
      </div>
    </div>
    
    <!-- 缓冲能量条 (细条) -->
    <div v-if="maxBufferEnergy > 0" class="buffer-bar-container">
       <div class="buffer-track">
         <div 
           class="buffer-fill" 
           :style="{ width: bufferPercent + '%' }"
           :class="{ warning: bufferPercent < 20 }"
         ></div>
       </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

interface Props {
  currentPower?: number
  maxPower?: number
  currentBufferEnergy?: number
  maxBufferEnergy?: number
  currentCapacitorEnergy?: number
  maxCapacitorEnergy?: number
  hasCapacitor?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  currentPower: 0,
  maxPower: 45,
  currentBufferEnergy: 0,
  maxBufferEnergy: 60,
  currentCapacitorEnergy: 0,
  maxCapacitorEnergy: 0,
  hasCapacitor: false
})

const powerPercent = computed(() => {
  if (props.maxPower === 0) return 0
  return Math.min(100, Math.round((props.currentPower / props.maxPower) * 100))
})

const bufferPercent = computed(() => {
  if (props.maxBufferEnergy === 0) return 0
  return Math.round((props.currentBufferEnergy / props.maxBufferEnergy) * 100)
})
</script>

<style scoped>
.power-display-wrapper {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: flex-end; /* 右对齐 */
  gap: 2px;
}

.power-bar-container {
  position: relative;
  width: 80%; /* 比血条短一点 */
  height: 16px;
  transform: skewX(-30deg);
  background: rgba(15, 23, 42, 0.6);
  border-bottom: 1px solid rgba(56, 189, 248, 0.3);
  display: flex;
  align-items: center;
}

.power-track {
  width: 100%;
  height: 100%;
  background: rgba(0, 0, 0, 0.2);
}

.power-fill {
  height: 100%;
  background: linear-gradient(90deg, #f59e0b, #fbbf24); /* 黄色代表功率 */
  box-shadow: 0 0 10px rgba(251, 191, 36, 0.4);
  transition: width 0.1s linear;
}

.power-text {
  position: absolute;
  right: -60px; /* 放在条的右边 */
  top: 0;
  height: 100%;
  display: flex;
  align-items: center;
  transform: skewX(30deg); /* 反向倾斜 */
  
  font-family: 'Arial', sans-serif;
  font-weight: 700;
  font-size: 14px;
  color: #ffffff;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.8);
  white-space: nowrap;
}

.buffer-bar-container {
  width: 80%;
  height: 4px;
  transform: skewX(-30deg);
  background: rgba(0, 0, 0, 0.4);
}

.buffer-track {
  width: 100%;
  height: 100%;
}

.buffer-fill {
  height: 100%;
  background: #22d3ee; /* 青色缓冲 */
  transition: width 0.1s linear;
}

.buffer-fill.warning {
  background: #ef4444; /* 缓冲低时变红 */
  box-shadow: 0 0 8px #ef4444;
}
</style>

<template>
  <div class="health-bar-container">
    <!-- 背景槽 -->
    <div class="health-track">
      <!-- 进度条 -->
      <div 
        class="health-fill"
        :style="{ width: healthPercent + '%' }"
        :class="{
          critical: healthPercent < 30,
          warning: healthPercent < 50 && healthPercent >= 30
        }"
      ></div>
    </div>
    
    <!-- 数值显示 (反向倾斜以保持直立) -->
    <div class="health-text">
      {{ currentHealth }} / {{ maxHealth }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

interface Props {
  currentHealth?: number
  maxHealth?: number
}

const props = withDefaults(defineProps<Props>(), {
  currentHealth: 0,
  maxHealth: 600
})

const healthPercent = computed(() => {
  if (props.maxHealth === 0) return 0
  return Math.min(100, Math.max(0, Math.round((props.currentHealth / props.maxHealth) * 100)))
})
</script>

<style scoped>
.health-bar-container {
  position: relative;
  width: 100%;
  height: 32px;
  /* 整体倾斜 */
  transform: skewX(-30deg);
  background: rgba(15, 23, 42, 0.8); /* 深蓝背景 */
  border: 1px solid rgba(56, 189, 248, 0.3); /* 浅蓝边框 */
  box-shadow: 0 0 10px rgba(14, 165, 233, 0.2);
  overflow: hidden;
}

.health-track {
  width: 100%;
  height: 100%;
  background: rgba(0, 0, 0, 0.3);
}

.health-fill {
  height: 100%;
  background: linear-gradient(90deg, #0ea5e9, #22d3ee); /* 亮青色渐变 */
  box-shadow: 0 0 15px rgba(34, 211, 238, 0.6);
  transition: width 0.3s ease-out;
  position: relative;
}

/* 警告色 (黄色) */
.health-fill.warning {
  background: linear-gradient(90deg, #eab308, #facc15);
  box-shadow: 0 0 15px rgba(250, 204, 21, 0.6);
}

/* 危险色 (红色) */
.health-fill.critical {
  background: linear-gradient(90deg, #ef4444, #f87171);
  box-shadow: 0 0 15px rgba(248, 113, 113, 0.6);
}

/* 装饰光效 */
.health-fill::after {
  content: '';
  position: absolute;
  top: 0;
  right: 0;
  width: 2px;
  height: 100%;
  background: rgba(255, 255, 255, 0.8);
  box-shadow: 0 0 4px #fff;
}

.health-text {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  /* 反向倾斜文字 */
  transform: skewX(30deg);
  
  font-family: 'Arial', sans-serif;
  font-weight: 800;
  font-size: 18px;
  color: #ffffff;
  text-shadow: 0 2px 4px rgba(0, 0, 0, 0.8);
  letter-spacing: 1px;
  z-index: 10;
}
</style>

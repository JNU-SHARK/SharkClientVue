<script setup lang="ts">
import { ref, computed, watch } from 'vue'

export interface CrosshairConfig {
  // 准星样式
  style: 'cross' | 'dot' | 'circle' | 'square' | 't-shape'
  // 颜色
  color: string
  // 外边框颜色
  outlineColor: string
  outlineThickness: number
  // 尺寸
  size: number
  thickness: number
  gap: number
  // 中心点
  centerDot: boolean
  centerDotSize: number
  // 动态效果
  dynamic: boolean
  dynamicSplit: number
  // 透明度
  opacity: number
}

interface Props {
  modelValue: CrosshairConfig
}

interface Emits {
  (e: 'update:modelValue', value: CrosshairConfig): void
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()

const config = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value)
})

// 预设颜色
const colorPresets = [
  { name: '绿色', value: '#00ff0d' },
  { name: '红色', value: '#ff0000' },
  { name: '蓝色', value: '#00ffff' },
  { name: '黄色', value: '#ffff00' },
  { name: '白色', value: '#ffffff' },
  { name: '粉色', value: '#ff00ff' }
]

// 预设配置
const presets = [
  {
    name: 'CS经典',
    config: {
      style: 'cross',
      size: 12,
      thickness: 2,
      gap: 4,
      centerDot: false,
      color: '#00ff0d',
      outlineThickness: 0,
      opacity: 0.85
    }
  },
  {
    name: 'Valorant',
    config: {
      style: 'cross',
      size: 8,
      thickness: 2,
      gap: 2,
      centerDot: true,
      centerDotSize: 2,
      color: '#ffffff',
      outlineThickness: 1,
      outlineColor: '#000000',
      opacity: 1
    }
  },
  {
    name: '点状',
    config: {
      style: 'dot',
      size: 4,
      centerDotSize: 4,
      color: '#00ffff',
      outlineThickness: 1,
      outlineColor: '#000000',
      opacity: 1
    }
  },
  {
    name: 'T型',
    config: {
      style: 't-shape',
      size: 14,
      thickness: 2,
      gap: 3,
      centerDot: true,
      centerDotSize: 2,
      color: '#ffff00',
      outlineThickness: 1,
      opacity: 0.9
    }
  }
]

function applyPreset(preset: (typeof presets)[0]) {
  config.value = { ...config.value, ...preset.config } as CrosshairConfig
}

function updateConfig<K extends keyof CrosshairConfig>(key: K, value: CrosshairConfig[K]) {
  config.value = { ...config.value, [key]: value }
}
</script>

<template>
  <div class="crosshair-settings">
    <!-- 预览区域 -->
    <div class="preview-section">
      <h4>实时预览</h4>
      <div class="preview-container">
        <div class="preview-bg">
          <!-- 动态准星预览 -->
          <div
            class="preview-crosshair"
            :style="{
              '--crosshair-color': config.color,
              '--crosshair-outline': config.outlineColor,
              '--crosshair-size': config.size + 'px',
              '--crosshair-thickness': config.thickness + 'px',
              '--crosshair-gap': config.gap + 'px',
              '--crosshair-outline-thickness': config.outlineThickness + 'px',
              '--crosshair-opacity': config.opacity,
              '--center-dot-size': config.centerDotSize + 'px'
            }"
            :data-style="config.style"
            :data-has-dot="config.centerDot"
          >
            <!-- 根据样式渲染不同的准星 -->
            <template v-if="config.style === 'cross'">
              <div class="line line-top"></div>
              <div class="line line-bottom"></div>
              <div class="line line-left"></div>
              <div class="line line-right"></div>
            </template>
            <template v-else-if="config.style === 't-shape'">
              <div class="line line-top"></div>
              <div class="line line-left"></div>
              <div class="line line-right"></div>
            </template>
            <template v-else-if="config.style === 'circle'">
              <div class="shape-circle"></div>
            </template>
            <template v-else-if="config.style === 'square'">
              <div class="shape-square"></div>
            </template>
            <div v-if="config.centerDot" class="center-dot"></div>
          </div>
        </div>
      </div>
    </div>

    <!-- 配置区域 -->
    <div class="config-section">
      <!-- 预设 -->
      <div class="form-group">
        <label>快速预设</label>
        <div class="preset-buttons">
          <button
            v-for="preset in presets"
            :key="preset.name"
            @click="applyPreset(preset)"
            class="preset-btn"
          >
            {{ preset.name }}
          </button>
        </div>
      </div>

      <!-- 准星样式 -->
      <div class="form-group">
        <label>准星样式</label>
        <select v-model="config.style" class="form-select">
          <option value="cross">十字</option>
          <option value="t-shape">T型</option>
          <option value="dot">点状</option>
          <option value="circle">圆形</option>
          <option value="square">方形</option>
        </select>
      </div>

      <!-- 颜色 -->
      <div class="form-group">
        <label>颜色</label>
        <div class="color-picker-row">
          <input
            type="color"
            :value="config.color"
            @input="updateConfig('color', ($event.target as HTMLInputElement).value)"
            class="color-input"
          />
          <div class="color-presets">
            <button
              v-for="preset in colorPresets"
              :key="preset.value"
              @click="updateConfig('color', preset.value)"
              class="color-preset-btn"
              :style="{ backgroundColor: preset.value }"
              :title="preset.name"
            ></button>
          </div>
        </div>
      </div>

      <!-- 尺寸参数 -->
      <div class="form-group" v-if="config.style !== 'dot'">
        <label>长度: {{ config.size }}</label>
        <input
          type="range"
          :value="config.size"
          @input="updateConfig('size', Number(($event.target as HTMLInputElement).value))"
          min="4"
          max="30"
          step="1"
          class="slider"
        />
      </div>

      <div class="form-group" v-if="config.style === 'cross' || config.style === 't-shape'">
        <label>粗细: {{ config.thickness }}</label>
        <input
          type="range"
          :value="config.thickness"
          @input="updateConfig('thickness', Number(($event.target as HTMLInputElement).value))"
          min="1"
          max="6"
          step="1"
          class="slider"
        />
      </div>

      <div class="form-group" v-if="config.style === 'cross' || config.style === 't-shape'">
        <label>间隙: {{ config.gap }}</label>
        <input
          type="range"
          :value="config.gap"
          @input="updateConfig('gap', Number(($event.target as HTMLInputElement).value))"
          min="0"
          max="15"
          step="1"
          class="slider"
        />
      </div>

      <!-- 外边框 -->
      <div class="form-group">
        <label>外边框粗细: {{ config.outlineThickness }}</label>
        <input
          type="range"
          :value="config.outlineThickness"
          @input="
            updateConfig('outlineThickness', Number(($event.target as HTMLInputElement).value))
          "
          min="0"
          max="3"
          step="1"
          class="slider"
        />
      </div>

      <div class="form-group" v-if="config.outlineThickness > 0">
        <label>外边框颜色</label>
        <input
          type="color"
          :value="config.outlineColor"
          @input="updateConfig('outlineColor', ($event.target as HTMLInputElement).value)"
          class="color-input"
        />
      </div>

      <!-- 中心点 -->
      <div class="form-group">
        <label class="checkbox-label">
          <input
            type="checkbox"
            :checked="config.centerDot"
            @change="updateConfig('centerDot', ($event.target as HTMLInputElement).checked)"
          />
          <span>显示中心点</span>
        </label>
      </div>

      <div class="form-group" v-if="config.centerDot">
        <label>中心点大小: {{ config.centerDotSize }}</label>
        <input
          type="range"
          :value="config.centerDotSize"
          @input="updateConfig('centerDotSize', Number(($event.target as HTMLInputElement).value))"
          min="1"
          max="8"
          step="1"
          class="slider"
        />
      </div>

      <!-- 透明度 -->
      <div class="form-group">
        <label>透明度: {{ Math.round(config.opacity * 100) }}%</label>
        <input
          type="range"
          :value="config.opacity"
          @input="updateConfig('opacity', Number(($event.target as HTMLInputElement).value))"
          min="0.1"
          max="1"
          step="0.05"
          class="slider"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.crosshair-settings {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 24px;
  padding: 16px 0;
}

.preview-section h4,
.config-section h4 {
  margin: 0 0 12px 0;
  color: rgba(255, 255, 255, 0.9);
  font-size: 14px;
  font-weight: 600;
}

/* 预览区域 */
.preview-container {
  background: rgba(0, 0, 0, 0.3);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 6px;
  padding: 12px;
  min-height: 400px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.preview-bg {
  width: 100%;
  height: 300px;
  background:
    linear-gradient(90deg, rgba(255, 255, 255, 0.02) 1px, transparent 1px),
    linear-gradient(rgba(255, 255, 255, 0.02) 1px, transparent 1px);
  background-size: 20px 20px;
  position: relative;
  border-radius: 4px;
  overflow: hidden;
}

.preview-crosshair {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 100px;
  height: 100px;
}

/* 准星线条 */
.line {
  position: absolute;
  background: var(--crosshair-color);
  opacity: var(--crosshair-opacity);
  box-shadow:
    0 0 calc(var(--crosshair-outline-thickness) * 1px) var(--crosshair-outline),
    inset 0 0 calc(var(--crosshair-outline-thickness) * 1px) var(--crosshair-outline);
}

.line-top {
  top: calc(50% - var(--crosshair-gap) - var(--crosshair-size));
  left: 50%;
  width: var(--crosshair-thickness);
  height: var(--crosshair-size);
  transform: translateX(-50%);
}

.line-bottom {
  top: calc(50% + var(--crosshair-gap));
  left: 50%;
  width: var(--crosshair-thickness);
  height: var(--crosshair-size);
  transform: translateX(-50%);
}

.line-left {
  top: 50%;
  left: calc(50% - var(--crosshair-gap) - var(--crosshair-size));
  width: var(--crosshair-size);
  height: var(--crosshair-thickness);
  transform: translateY(-50%);
}

.line-right {
  top: 50%;
  left: calc(50% + var(--crosshair-gap));
  width: var(--crosshair-size);
  height: var(--crosshair-thickness);
  transform: translateY(-50%);
}

/* 中心点 */
.center-dot {
  position: absolute;
  top: 50%;
  left: 50%;
  width: var(--center-dot-size);
  height: var(--center-dot-size);
  background: var(--crosshair-color);
  border-radius: 50%;
  transform: translate(-50%, -50%);
  opacity: var(--crosshair-opacity);
  box-shadow: 0 0 calc(var(--crosshair-outline-thickness) * 1px) var(--crosshair-outline);
}

/* 圆形和方形样式 */
.shape-circle,
.shape-square {
  position: absolute;
  top: 50%;
  left: 50%;
  width: calc(var(--crosshair-size) * 2);
  height: calc(var(--crosshair-size) * 2);
  transform: translate(-50%, -50%);
  border: var(--crosshair-thickness) solid var(--crosshair-color);
  opacity: var(--crosshair-opacity);
  box-shadow:
    0 0 calc(var(--crosshair-outline-thickness) * 1px) var(--crosshair-outline),
    inset 0 0 calc(var(--crosshair-outline-thickness) * 1px) var(--crosshair-outline);
}

.shape-circle {
  border-radius: 50%;
}

/* 配置区域 */
.config-section {
  max-height: 500px;
  overflow-y: auto;
  padding-right: 8px;
}

.config-section::-webkit-scrollbar {
  width: 6px;
}

.config-section::-webkit-scrollbar-track {
  background: rgba(255, 255, 255, 0.05);
  border-radius: 3px;
}

.config-section::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.2);
  border-radius: 3px;
}

.form-group {
  margin-bottom: 16px;
}

.form-group label {
  display: block;
  color: rgba(255, 255, 255, 0.7);
  font-size: 13px;
  margin-bottom: 6px;
}

.form-select {
  width: 100%;
  padding: 8px 12px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 4px;
  color: white;
  font-size: 13px;
}

.slider {
  width: 100%;
  height: 4px;
  border-radius: 2px;
  background: rgba(255, 255, 255, 0.1);
  outline: none;
  -webkit-appearance: none;
  appearance: none;
}

.slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #00ff0d;
  cursor: pointer;
  box-shadow: 0 0 8px rgba(0, 255, 13, 0.5);
}

.slider::-moz-range-thumb {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #00ff0d;
  cursor: pointer;
  border: none;
}

.color-picker-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.color-input {
  width: 50px;
  height: 32px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: 4px;
  cursor: pointer;
  background: transparent;
}

.color-presets {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.color-preset-btn {
  width: 24px;
  height: 24px;
  border: 2px solid rgba(255, 255, 255, 0.3);
  border-radius: 4px;
  cursor: pointer;
  transition:
    transform 0.2s,
    border-color 0.2s;
}

.color-preset-btn:hover {
  transform: scale(1.1);
  border-color: rgba(255, 255, 255, 0.8);
}

.checkbox-label {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  user-select: none;
}

.checkbox-label input[type='checkbox'] {
  width: 16px;
  height: 16px;
  cursor: pointer;
}

.preset-buttons {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 8px;
}

.preset-btn {
  padding: 8px 12px;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.15);
  border-radius: 4px;
  color: rgba(255, 255, 255, 0.8);
  font-size: 12px;
  cursor: pointer;
  transition: all 0.2s;
}

.preset-btn:hover {
  background: rgba(255, 255, 255, 0.15);
  border-color: rgba(255, 255, 255, 0.3);
  color: white;
}
</style>

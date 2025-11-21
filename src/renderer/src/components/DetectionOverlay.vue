<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted } from 'vue'

export interface Detection {
  bbox: [number, number, number, number] // [x1, y1, x2, y2]
  class_id?: number
  class_name: string
  confidence: number
  team?: string // 'red' | 'blue' | 'neutral'
}

interface Props {
  detections: Detection[]
  videoWidth: number
  videoHeight: number
  enabled: boolean
}

const props = defineProps<Props>()
const canvasRef = ref<HTMLCanvasElement | null>(null)

// 队伍颜色映射（优先使用队伍信息）
const TEAM_COLORS: Record<string, string> = {
  'red': '#ff3333',        // 红队 - 亮红色
  'blue': '#3399ff',       // 蓝队 - 亮蓝色
  'neutral': '#ffcc00'     // 中立 - 金色
}

// 类别颜色映射（回退方案）
const CLASS_COLORS: Record<string, string> = {
  'armor': '#00ff00',      // 绿色 - 装甲板
  'red_armor': '#ff3333',  // 红色装甲
  'blue_armor': '#3399ff', // 蓝色装甲
  'car': '#ffcc00',        // 金色 - 车辆
  'robot': '#ff00ff',      // 紫色 - 机器人
  'base': '#00ffff',       // 青色 - 基地
  'default': '#ffffff'     // 白色 - 默认
}

// 获取检测框颜色
function getColor(det: Detection): string {
  // 优先使用队伍颜色
  if (det.team && TEAM_COLORS[det.team]) {
    return TEAM_COLORS[det.team]
  }
  // 其次使用类别颜色
  const className = det.class_name.toLowerCase()
  return CLASS_COLORS[className] || CLASS_COLORS['default']
}

// 更新 Canvas 分辨率以匹配显示尺寸
function updateCanvasSize() {
  const canvas = canvasRef.value
  if (!canvas) return

  // 获取 Canvas 的显示尺寸（CSS 尺寸）
  const rect = canvas.getBoundingClientRect()
  const displayWidth = rect.width
  const displayHeight = rect.height

  // 获取设备像素比，确保高 DPI 屏幕清晰
  const dpr = window.devicePixelRatio || 1

  // 设置 Canvas 的实际像素尺寸
  canvas.width = displayWidth * dpr
  canvas.height = displayHeight * dpr

  // 缩放绘图上下文以匹配设备像素比
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.scale(dpr, dpr)
  }

  console.log(`[DetectionOverlay] Canvas 尺寸更新: ${canvas.width}x${canvas.height} (显示: ${displayWidth}x${displayHeight}, DPR: ${dpr})`)
}

function drawDetections() {
  const canvas = canvasRef.value
  if (!canvas) return

  const ctx = canvas.getContext('2d')
  if (!ctx) return

  // 获取 Canvas 显示尺寸和实际尺寸
  const rect = canvas.getBoundingClientRect()
  const displayWidth = rect.width
  const displayHeight = rect.height

  // 清空画布
  ctx.clearRect(0, 0, displayWidth, displayHeight)

  if (!props.enabled || props.detections.length === 0) return

  // 计算缩放比例：从视频分辨率到显示尺寸
  const scaleX = displayWidth / props.videoWidth
  const scaleY = displayHeight / props.videoHeight

  // 绘制每个检测框
  props.detections.forEach((det) => {
    // 将检测框坐标从视频分辨率缩放到显示尺寸
    const [x1_orig, y1_orig, x2_orig, y2_orig] = det.bbox
    const x1 = x1_orig * scaleX
    const y1 = y1_orig * scaleY
    const x2 = x2_orig * scaleX
    const y2 = y2_orig * scaleY
    
    const color = getColor(det)
    const boxWidth = x2 - x1
    const boxHeight = y2 - y1

    // 启用阴影效果
    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)'
    ctx.shadowBlur = 4
    ctx.shadowOffsetX = 2
    ctx.shadowOffsetY = 2

    // 绘制边界框
    ctx.strokeStyle = color
    ctx.lineWidth = 3
    ctx.strokeRect(x1, y1, boxWidth, boxHeight)

    // 绘制四角标记（增强视觉效果）
    const cornerLen = Math.min(20, boxWidth / 4, boxHeight / 4)
    ctx.lineWidth = 4
    // 左上角
    ctx.beginPath()
    ctx.moveTo(x1, y1 + cornerLen)
    ctx.lineTo(x1, y1)
    ctx.lineTo(x1 + cornerLen, y1)
    ctx.stroke()
    // 右上角
    ctx.beginPath()
    ctx.moveTo(x2 - cornerLen, y1)
    ctx.lineTo(x2, y1)
    ctx.lineTo(x2, y1 + cornerLen)
    ctx.stroke()
    // 左下角
    ctx.beginPath()
    ctx.moveTo(x1, y2 - cornerLen)
    ctx.lineTo(x1, y2)
    ctx.lineTo(x1 + cornerLen, y2)
    ctx.stroke()
    // 右下角
    ctx.beginPath()
    ctx.moveTo(x2 - cornerLen, y2)
    ctx.lineTo(x2, y2)
    ctx.lineTo(x2, y2 - cornerLen)
    ctx.stroke()

    // 禁用阴影（避免影响文字）
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0

    // 绘制标签
    const label = `${det.class_name} ${(det.confidence * 100).toFixed(0)}%`
    ctx.font = 'bold 16px Arial, sans-serif'
    const textMetrics = ctx.measureText(label)
    const textWidth = textMetrics.width
    const padding = 10
    const tagHeight = 28

    // 标签背景
    ctx.fillStyle = color
    ctx.fillRect(x1, y1 - tagHeight, textWidth + padding * 2, tagHeight)

    // 标签文字
    ctx.fillStyle = '#ffffff'
    ctx.fillText(label, x1 + padding, y1 - 8)

    // 绘制中心十字准星
    const centerX = (x1 + x2) / 2
    const centerY = (y1 + y2) / 2
    const crossSize = 10
    ctx.strokeStyle = color
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(centerX - crossSize, centerY)
    ctx.lineTo(centerX + crossSize, centerY)
    ctx.moveTo(centerX, centerY - crossSize)
    ctx.lineTo(centerX, centerY + crossSize)
    ctx.stroke()

    // 绘制中心点
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(centerX, centerY, 4, 0, 2 * Math.PI)
    ctx.fill()
  })
}

// 监听检测结果变化和窗口大小变化
watch(
  () => [props.detections, props.enabled, props.videoWidth, props.videoHeight],
  () => {
    updateCanvasSize()
    drawDetections()
  },
  { deep: true }
)

// 初始化
onMounted(() => {
  updateCanvasSize()
  drawDetections()
  
  // 监听窗口大小变化
  window.addEventListener('resize', () => {
    updateCanvasSize()
    drawDetections()
  })
})

onUnmounted(() => {
  window.removeEventListener('resize', updateCanvasSize)
  const canvas = canvasRef.value
  if (canvas) {
    const ctx = canvas.getContext('2d')
    ctx?.clearRect(0, 0, canvas.width, canvas.height)
  }
})
</script>

<template>
  <canvas
    ref="canvasRef"
    class="detection-overlay"
  />
</template>

<style scoped>
.detection-overlay {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 10;
}
</style>

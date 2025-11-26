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

// 性能优化：使用 RAF 节流，避免过度重绘
let rafId: number | null = null
let needsRedraw = false

// 队伍颜色映射（优先使用队伍信息）
const TEAM_COLORS: Record<string, string> = {
  red: '#ff3333', // 红队 - 亮红色
  blue: '#3399ff', // 蓝队 - 亮蓝色
  neutral: '#ffcc00' // 中立 - 金色
}

// 类别颜色映射（回退方案）
const CLASS_COLORS: Record<string, string> = {
  armor: '#00ff00', // 绿色 - 装甲板
  red_armor: '#ff3333', // 红色装甲
  blue_armor: '#3399ff', // 蓝色装甲
  car: '#ffcc00', // 金色 - 车辆
  robot: '#ff00ff', // 紫色 - 机器人
  base: '#00ffff', // 青色 - 基地
  default: '#ffffff' // 白色 - 默认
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

// 更新 Canvas 分辨率以匹配显示尺寸并考虑 DPR
function updateCanvasSize() {
  const canvas = canvasRef.value
  if (!canvas) return

  const rect = canvas.getBoundingClientRect()
  const dpr = window.devicePixelRatio || 1

  // 设置 canvas 的实际像素，乘以 DPR
  if (canvas.width !== rect.width * dpr || canvas.height !== rect.height * dpr) {
    canvas.width = rect.width * dpr
    canvas.height = rect.height * dpr
  }
}

function drawDetections() {
  if (rafId !== null) {
    // 已有待处理的绘制任务，标记需要重绘
    needsRedraw = true
    return
  }

  rafId = requestAnimationFrame(() => {
    rafId = null
    
    const canvas = canvasRef.value
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const { width: canvasWidth, height: canvasHeight } = canvas
    const dpr = window.devicePixelRatio || 1

    // 清空画布
    ctx.clearRect(0, 0, canvasWidth, canvasHeight)

    if (!props.enabled || props.detections.length === 0) {
      if (needsRedraw) {
        needsRedraw = false
        drawDetections()
      }
      return
    }

  // 计算缩放比例时，要用 CSS 显示尺寸 (canvasWidth / dpr)
  const displayWidth = canvasWidth / dpr
  const displayHeight = canvasHeight / dpr

  const scaleX = displayWidth / props.videoWidth
  const scaleY = displayHeight / props.videoHeight

  // 绘制每个检测框
  props.detections.forEach((det) => {
    // 1. 将坐标从视频原始尺寸缩放到 Canvas 的 CSS 显示尺寸
    const [x1_orig, y1_orig, x2_orig, y2_orig] = det.bbox
    let x1 = x1_orig * scaleX
    let y1 = y1_orig * scaleY
    let x2 = x2_orig * scaleX
    let y2 = y2_orig * scaleY

    // 2. 将 CSS 尺寸坐标乘以 DPR，得到在 Canvas 上的实际绘制坐标
    x1 *= dpr
    y1 *= dpr
    x2 *= dpr
    y2 *= dpr

    const color = getColor(det)
    const boxWidth = x2 - x1
    const boxHeight = y2 - y1

    ctx.save()

    // 所有绘制参数（线宽，字体大小等）都要乘以 DPR
    const lineWidth = 2 * dpr
    const cornerLen = Math.min(15 * dpr, boxWidth / 4, boxHeight / 4)

    // 绘制边界框
    ctx.strokeStyle = color
    ctx.lineWidth = lineWidth
    ctx.strokeRect(x1, y1, boxWidth, boxHeight)

    // 绘制四角
    ctx.lineWidth = lineWidth + 1 * dpr
    ctx.beginPath()
    ctx.moveTo(x1, y1 + cornerLen)
    ctx.lineTo(x1, y1)
    ctx.lineTo(x1 + cornerLen, y1)
    ctx.moveTo(x2 - cornerLen, y1)
    ctx.lineTo(x2, y1)
    ctx.lineTo(x2, y1 + cornerLen)
    ctx.moveTo(x1, y2 - cornerLen)
    ctx.lineTo(x1, y2)
    ctx.lineTo(x1 + cornerLen, y2)
    ctx.moveTo(x2 - cornerLen, y2)
    ctx.lineTo(x2, y2)
    ctx.lineTo(x2, y2 - cornerLen)
    ctx.stroke()

    // 绘制标签
    const label = `${det.class_name} ${(det.confidence * 100).toFixed(0)}%`
    const fontSize = 14 * dpr
    ctx.font = `bold ${fontSize}px Arial, sans-serif`
    const textMetrics = ctx.measureText(label)
    const textWidth = textMetrics.width
    const padding = 8 * dpr
    const tagHeight = 22 * dpr

    ctx.fillStyle = color
    ctx.fillRect(x1, y1 - tagHeight, textWidth + padding * 2, tagHeight)

    ctx.fillStyle = '#ffffff'
    ctx.fillText(label, x1 + padding, y1 - (tagHeight - fontSize) / 2 - 1 * dpr)

    ctx.restore()
  })

    // 检查是否有待处理的重绘请求
    if (needsRedraw) {
      needsRedraw = false
      drawDetections()
    }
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
  // 清理 RAF
  if (rafId !== null) {
    cancelAnimationFrame(rafId)
    rafId = null
  }
  
  window.removeEventListener('resize', updateCanvasSize)
  const canvas = canvasRef.value
  if (canvas) {
    const ctx = canvas.getContext('2d')
    ctx?.clearRect(0, 0, canvas.width, canvas.height)
  }
})
</script>

<template>
  <canvas ref="canvasRef" class="detection-overlay" />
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

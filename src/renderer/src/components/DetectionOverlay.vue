<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted, reactive, computed } from 'vue'
import { useDashboardStore } from '@renderer/store'
import { storeToRefs } from 'pinia'

// 获取 store
const store = useDashboardStore()
const { detections, detectionEnabled, detectionFrameSize, videoSize } = storeToRefs(store)

export interface Detection {
  bbox: [number, number, number, number] // [x1, y1, x2, y2]
  class_id?: number
  class_name: string
  confidence: number
  team?: string // 'red' | 'blue' | 'neutral'
  parent_car_id?: number // 装甲板所属车辆 ID
}

// 车辆跟踪数据（包含模拟血量）
interface CarTrackData {
  id: string // 车辆编号（如 R1, B3）
  team: 'red' | 'blue' | 'neutral'
  health: number // 血量百分比 0-100
  maxHealth: number // 最大血量
  centerX: number // 车辆中心 X
  centerY: number // 车辆中心 Y
  bbox: [number, number, number, number]
  lastSeen: number // 上次检测时间戳
}

// 计算实际使用的视频宽高
const effectiveVideoWidth = computed(() => detectionFrameSize.value.width || videoSize.value.width)
const effectiveVideoHeight = computed(
  () => detectionFrameSize.value.height || videoSize.value.height
)

const canvasRef = ref<HTMLCanvasElement | null>(null)

// 性能优化：使用 RAF 节流，避免过度重绘
let rafId: number | null = null
let needsRedraw = false

// 模拟血量数据存储（按车辆编号索引）
const simulatedHealth = reactive<Record<string, { health: number; lastUpdate: number }>>({})

// 队伍颜色映射
const TEAM_COLORS: Record<string, { primary: string; secondary: string; bg: string }> = {
  red: {
    primary: '#ff3333',
    secondary: '#ff6666',
    bg: 'rgba(255, 51, 51, 0.3)'
  },
  blue: {
    primary: '#3399ff',
    secondary: '#66b3ff',
    bg: 'rgba(51, 153, 255, 0.3)'
  },
  neutral: {
    primary: '#ffcc00',
    secondary: '#ffdd55',
    bg: 'rgba(255, 204, 0, 0.3)'
  }
}

// 从类名判断队伍
function getTeamFromClassName(className: string): 'red' | 'blue' | 'neutral' {
  const name = className.toUpperCase()
  if (name.startsWith('R')) return 'red'
  if (name.startsWith('B')) return 'blue'
  return 'neutral'
}

// 获取或初始化模拟血量
function getSimulatedHealth(carId: string): number {
  const now = Date.now()
  if (!simulatedHealth[carId]) {
    // 初始化血量为 60-100 之间的随机值
    simulatedHealth[carId] = {
      health: 60 + Math.random() * 40,
      lastUpdate: now
    }
  }

  // 每秒随机波动血量（模拟战斗）
  const data = simulatedHealth[carId]
  if (now - data.lastUpdate > 500) {
    // 随机增减血量
    const change = (Math.random() - 0.5) * 10
    data.health = Math.max(5, Math.min(100, data.health + change))
    data.lastUpdate = now
  }

  return data.health
}

// 检查装甲板是否在车辆 ROI 内
function isArmorInCarROI(armor: Detection, car: Detection, expandRatio: number = 0.15): boolean {
  const [cx1, cy1, cx2, cy2] = car.bbox
  const cw = cx2 - cx1
  const ch = cy2 - cy1
  const expandW = cw * expandRatio
  const expandH = ch * expandRatio

  const roiX1 = cx1 - expandW
  const roiY1 = cy1 - expandH
  const roiX2 = cx2 + expandW
  const roiY2 = cy2 + expandH

  const [ax1, ay1, ax2, ay2] = armor.bbox
  const armorCenterX = (ax1 + ax2) / 2
  const armorCenterY = (ay1 + ay2) / 2

  return (
    armorCenterX >= roiX1 && armorCenterX <= roiX2 && armorCenterY >= roiY1 && armorCenterY <= roiY2
  )
}

// 处理检测结果，关联车辆和装甲板
function processDetections(detections: Detection[]): CarTrackData[] {
  const cars = detections.filter(
    (d) => d.class_name.toLowerCase() === 'car' || d.class_name.toLowerCase() === 'robot'
  )
  const armors = detections.filter(
    (d) => d.class_name.toLowerCase() !== 'car' && d.class_name.toLowerCase() !== 'robot'
  )

  const result: CarTrackData[] = []

  cars.forEach((car, carIdx) => {
    // 找到该车辆 ROI 内置信度最高的装甲板
    let bestArmor: Detection | undefined = undefined
    let bestConfidence = 0

    for (const armor of armors) {
      // 如果装甲板有 parent_car_id，优先使用
      if (armor.parent_car_id !== undefined) {
        if (armor.parent_car_id === carIdx && armor.confidence > bestConfidence) {
          bestArmor = armor
          bestConfidence = armor.confidence
        }
      } else if (isArmorInCarROI(armor, car) && armor.confidence > bestConfidence) {
        bestArmor = armor
        bestConfidence = armor.confidence
      }
    }

    // 确定车辆编号和队伍
    let carId = `C${carIdx + 1}` // 默认编号
    let team: 'red' | 'blue' | 'neutral' = 'neutral'

    if (bestArmor) {
      carId = bestArmor!.class_name.toUpperCase()
      team = bestArmor!.team
        ? (bestArmor!.team as 'red' | 'blue' | 'neutral')
        : getTeamFromClassName(bestArmor!.class_name)
    }

    const [x1, y1, x2, y2] = car.bbox
    const centerX = (x1 + x2) / 2
    const centerY = (y1 + y2) / 2

    result.push({
      id: carId,
      team,
      health: getSimulatedHealth(carId),
      maxHealth: 100,
      centerX,
      centerY,
      bbox: car.bbox,
      lastSeen: Date.now()
    })
  })

  return result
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

// 绘制科技风格十字中心标点
function drawCrosshair(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
  dpr: number
) {
  const halfSize = size / 2
  const innerGap = 4 * dpr // 中心间隙
  const lineWidth = 2 * dpr

  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = lineWidth
  ctx.lineCap = 'square'
  ctx.shadowColor = color
  ctx.shadowBlur = 4 * dpr

  // 四条短线（带中心间隙）
  // 上
  ctx.beginPath()
  ctx.moveTo(x, y - halfSize)
  ctx.lineTo(x, y - innerGap)
  ctx.stroke()

  // 下
  ctx.beginPath()
  ctx.moveTo(x, y + innerGap)
  ctx.lineTo(x, y + halfSize)
  ctx.stroke()

  // 左
  ctx.beginPath()
  ctx.moveTo(x - halfSize, y)
  ctx.lineTo(x - innerGap, y)
  ctx.stroke()

  // 右
  ctx.beginPath()
  ctx.moveTo(x + innerGap, y)
  ctx.lineTo(x + halfSize, y)
  ctx.stroke()

  // 四角装饰（科技感）
  const cornerOffset = halfSize * 0.7
  const cornerLen = 4 * dpr
  ctx.lineWidth = 1.5 * dpr

  // 左上
  ctx.beginPath()
  ctx.moveTo(x - cornerOffset, y - cornerOffset + cornerLen)
  ctx.lineTo(x - cornerOffset, y - cornerOffset)
  ctx.lineTo(x - cornerOffset + cornerLen, y - cornerOffset)
  ctx.stroke()

  // 右上
  ctx.beginPath()
  ctx.moveTo(x + cornerOffset - cornerLen, y - cornerOffset)
  ctx.lineTo(x + cornerOffset, y - cornerOffset)
  ctx.lineTo(x + cornerOffset, y - cornerOffset + cornerLen)
  ctx.stroke()

  // 左下
  ctx.beginPath()
  ctx.moveTo(x - cornerOffset, y + cornerOffset - cornerLen)
  ctx.lineTo(x - cornerOffset, y + cornerOffset)
  ctx.lineTo(x - cornerOffset + cornerLen, y + cornerOffset)
  ctx.stroke()

  // 右下
  ctx.beginPath()
  ctx.moveTo(x + cornerOffset - cornerLen, y + cornerOffset)
  ctx.lineTo(x + cornerOffset, y + cornerOffset)
  ctx.lineTo(x + cornerOffset, y + cornerOffset - cornerLen)
  ctx.stroke()

  ctx.shadowBlur = 0

  // 中心小菱形
  ctx.fillStyle = color
  const diamondSize = 2.5 * dpr
  ctx.beginPath()
  ctx.moveTo(x, y - diamondSize)
  ctx.lineTo(x + diamondSize, y)
  ctx.lineTo(x, y + diamondSize)
  ctx.lineTo(x - diamondSize, y)
  ctx.closePath()
  ctx.fill()

  ctx.restore()
}

// 绘制虚线连接
function drawDashedLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  dpr: number
) {
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = 1.5 * dpr
  ctx.setLineDash([6 * dpr, 4 * dpr])
  ctx.lineCap = 'round'

  ctx.beginPath()
  ctx.moveTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.stroke()

  ctx.setLineDash([])
  ctx.restore()
}

// 绘制科技风格血量指示条（编号和血条一排排列）
function drawHealthBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  health: number,
  team: 'red' | 'blue' | 'neutral',
  carId: string,
  dpr: number
) {
  const colors = TEAM_COLORS[team]
  const healthPercent = Math.max(0, Math.min(100, health)) / 100

  ctx.save()

  // ===== 布局计算 =====
  const labelWidth = 32 * dpr // 编号区域宽度
  const gap = 8 * dpr // 编号与血条间距
  const barX = x + labelWidth + gap
  const barWidth = width - labelWidth - gap
  const barFillWidth = barWidth * healthPercent

  // ===== 1. 编号标签（科技六边形风格） =====
  const labelCenterX = x + labelWidth / 2
  const labelCenterY = y + height / 2

  // 六边形背景
  drawHexagon(ctx, labelCenterX, labelCenterY, height * 0.65, colors.bg, colors.primary, 1.5 * dpr)

  // 编号文字
  const fontSize = 11 * dpr
  ctx.font = `bold ${fontSize}px 'Consolas', 'Monaco', monospace`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = colors.primary
  ctx.shadowColor = colors.primary
  ctx.shadowBlur = 6 * dpr
  ctx.fillText(carId, labelCenterX, labelCenterY)
  ctx.shadowBlur = 0

  // ===== 2. 血条主体（科技斜切风格） =====
  const skew = 5 * dpr // 斜切角度

  // 背景框（深色 + 边框）
  ctx.fillStyle = 'rgba(0, 0, 0, 0.75)'
  ctx.beginPath()
  ctx.moveTo(barX + skew, y)
  ctx.lineTo(barX + barWidth, y)
  ctx.lineTo(barX + barWidth - skew, y + height)
  ctx.lineTo(barX, y + height)
  ctx.closePath()
  ctx.fill()

  // 外边框发光效果
  ctx.strokeStyle = colors.primary
  ctx.lineWidth = 1.5 * dpr
  ctx.shadowColor = colors.primary
  ctx.shadowBlur = 5 * dpr
  ctx.stroke()
  ctx.shadowBlur = 0

  // 内边框（双层效果）
  ctx.strokeStyle = `${colors.primary}40`
  ctx.lineWidth = 1 * dpr
  ctx.beginPath()
  ctx.moveTo(barX + skew + 2 * dpr, y + 2 * dpr)
  ctx.lineTo(barX + barWidth - 2 * dpr, y + 2 * dpr)
  ctx.lineTo(barX + barWidth - skew - 2 * dpr, y + height - 2 * dpr)
  ctx.lineTo(barX + 2 * dpr, y + height - 2 * dpr)
  ctx.closePath()
  ctx.stroke()

  // 血量填充（渐变 + 斜切）
  if (barFillWidth > skew) {
    // 根据血量百分比选择颜色
    let fillColor1: string, fillColor2: string, glowColor: string
    if (healthPercent > 0.6) {
      fillColor1 = colors.primary
      fillColor2 = colors.secondary
      glowColor = colors.primary
    } else if (healthPercent > 0.3) {
      fillColor1 = '#ff9500'
      fillColor2 = '#ffcc44'
      glowColor = '#ff9500'
    } else {
      fillColor1 = '#ff2222'
      fillColor2 = '#ff5555'
      glowColor = '#ff2222'
    }

    // 主渐变填充
    const gradient = ctx.createLinearGradient(barX, y, barX, y + height)
    gradient.addColorStop(0, fillColor2)
    gradient.addColorStop(0.5, fillColor1)
    gradient.addColorStop(1, fillColor2)

    ctx.fillStyle = gradient
    ctx.shadowColor = glowColor
    ctx.shadowBlur = 4 * dpr
    ctx.beginPath()
    ctx.moveTo(barX + skew + 2 * dpr, y + 2 * dpr)
    ctx.lineTo(barX + Math.min(barFillWidth, barWidth - 2 * dpr), y + 2 * dpr)
    ctx.lineTo(
      barX + Math.min(barFillWidth - skew, barWidth - skew - 2 * dpr),
      y + height - 2 * dpr
    )
    ctx.lineTo(barX + 2 * dpr, y + height - 2 * dpr)
    ctx.closePath()
    ctx.fill()
    ctx.shadowBlur = 0

    // 高光条（顶部）
    ctx.fillStyle = 'rgba(255, 255, 255, 0.3)'
    ctx.beginPath()
    ctx.moveTo(barX + skew + 2 * dpr, y + 2 * dpr)
    ctx.lineTo(barX + Math.min(barFillWidth, barWidth - 2 * dpr), y + 2 * dpr)
    ctx.lineTo(barX + Math.min(barFillWidth, barWidth - 2 * dpr), y + 4 * dpr)
    ctx.lineTo(barX + skew + 2 * dpr, y + 4 * dpr)
    ctx.closePath()
    ctx.fill()

    // 分段标记线（每 25% 一条）
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.4)'
    ctx.lineWidth = 1 * dpr
    for (let pct = 0.25; pct < 1; pct += 0.25) {
      const segX = barX + barWidth * pct
      if (segX < barX + barFillWidth) {
        ctx.beginPath()
        ctx.moveTo(segX, y + 3 * dpr)
        ctx.lineTo(segX - skew * pct, y + height - 3 * dpr)
        ctx.stroke()
      }
    }
  }

  // ===== 3. 血量百分比数值 =====
  const healthText = `${Math.round(health)}`
  ctx.font = `bold ${10 * dpr}px 'Consolas', 'Monaco', monospace`
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'
  ctx.shadowColor = 'rgba(0, 0, 0, 0.8)'
  ctx.shadowBlur = 2 * dpr
  ctx.fillStyle = '#ffffff'
  ctx.fillText(healthText, barX + barWidth - 8 * dpr, y + height / 2)
  ctx.shadowBlur = 0

  // ===== 4. 装饰性角标 =====
  const cornerSize = 4 * dpr
  ctx.strokeStyle = colors.primary
  ctx.lineWidth = 2 * dpr
  ctx.shadowColor = colors.primary
  ctx.shadowBlur = 3 * dpr

  // 左上角
  ctx.beginPath()
  ctx.moveTo(barX + skew, y)
  ctx.lineTo(barX + skew + cornerSize * 1.5, y)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(barX + skew, y)
  ctx.lineTo(barX + skew - cornerSize * 0.6, y + cornerSize)
  ctx.stroke()

  // 右下角
  ctx.beginPath()
  ctx.moveTo(barX + barWidth - skew, y + height)
  ctx.lineTo(barX + barWidth - skew - cornerSize * 1.5, y + height)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(barX + barWidth - skew, y + height)
  ctx.lineTo(barX + barWidth - skew + cornerSize * 0.6, y + height - cornerSize)
  ctx.stroke()

  ctx.shadowBlur = 0
  ctx.stroke()

  ctx.restore()
}

// 绘制六边形
function drawHexagon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  fillColor: string,
  strokeColor: string,
  lineWidth: number
) {
  ctx.save()
  ctx.beginPath()
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i - Math.PI / 2
    const x = cx + radius * Math.cos(angle)
    const y = cy + radius * Math.sin(angle)
    if (i === 0) {
      ctx.moveTo(x, y)
    } else {
      ctx.lineTo(x, y)
    }
  }
  ctx.closePath()
  ctx.fillStyle = fillColor
  ctx.fill()
  ctx.strokeStyle = strokeColor
  ctx.lineWidth = lineWidth
  ctx.stroke()
  ctx.restore()
}

// 绘制车辆跟踪 HUD
function drawCarTrackingHUD(ctx: CanvasRenderingContext2D, carData: CarTrackData[], dpr: number) {
  carData.forEach((car) => {
    const colors = TEAM_COLORS[car.team]

    // 计算中心点位置
    const centerX = car.centerX
    const centerY = car.centerY

    // 血条位置（车辆上方）- 加宽以容纳编号+血条横排
    const barWidth = 180 * dpr // 加宽：编号(32) + 间距(8) + 血条(140)
    const barHeight = 20 * dpr // 加高
    const barY = car.bbox[1] - 55 * dpr // 在车辆顶部上方
    const barX = centerX - barWidth / 2

    // 绘制虚线连接（从中心到血条底部中心）
    const lineEndX = barX + (32 * dpr) / 2 // 连接到编号六边形中心
    drawDashedLine(ctx, centerX, centerY, lineEndX, barY + barHeight, colors.secondary, dpr)

    // 绘制十字中心标点
    const crosshairSize = 20 * dpr
    drawCrosshair(ctx, centerX, centerY, crosshairSize, colors.primary, dpr)

    // 绘制血量指示条（科技风格，编号和血条一排）
    drawHealthBar(ctx, barX, barY, barWidth, barHeight, car.health, car.team, car.id, dpr)
  })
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

    if (!detectionEnabled.value || detections.value.length === 0) {
      if (needsRedraw) {
        needsRedraw = false
        drawDetections()
      }
      return
    }

    // 计算缩放比例时，要用 CSS 显示尺寸 (canvasWidth / dpr)
    const displayWidth = canvasWidth / dpr
    const displayHeight = canvasHeight / dpr

    const scaleX = displayWidth / effectiveVideoWidth.value
    const scaleY = displayHeight / effectiveVideoHeight.value

    // 处理检测结果，关联车辆和装甲板
    const carTrackData = processDetections(detections.value)

    // 缩放车辆跟踪数据到 Canvas 坐标
    const scaledCarData: CarTrackData[] = carTrackData.map((car) => {
      const [x1, y1, x2, y2] = car.bbox
      return {
        ...car,
        centerX: car.centerX * scaleX * dpr,
        centerY: car.centerY * scaleY * dpr,
        bbox: [x1 * scaleX * dpr, y1 * scaleY * dpr, x2 * scaleX * dpr, y2 * scaleY * dpr] as [
          number,
          number,
          number,
          number
        ]
      }
    })

    // 绘制车辆跟踪 HUD
    drawCarTrackingHUD(ctx, scaledCarData, dpr)

    // 检查是否有待处理的重绘请求
    if (needsRedraw) {
      needsRedraw = false
      drawDetections()
    }
  })
}

// 监听检测结果变化和窗口大小变化
watch(
  () => [
    detections.value,
    detectionEnabled.value,
    effectiveVideoWidth.value,
    effectiveVideoHeight.value
  ],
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

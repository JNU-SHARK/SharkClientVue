<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted } from 'vue'

export interface Detection {
  bbox: [number, number, number, number] // [x1, y1, x2, y2]
  class_id?: number
  class_name: string
  confidence: number
  team?: string // 'red' | 'blue' | 'neutral'
}

// 车辆和装甲板的关联结果
interface VehicleInfo {
  carBbox: [number, number, number, number]
  vehicleNumber: string // 如 "R3", "B7"
  confidence: number
  team: string
  health: number
}

interface Props {
  detections: Detection[]
  videoWidth: number
  videoHeight: number
  enabled: boolean
}

const props = defineProps<Props>()
const canvasRef = ref<HTMLCanvasElement | null>(null)

// 队伍配色方案（高对比度、科幻风格）
const TEAM_COLORS = {
  red: {
    primary: '#FF4444', // 主色 - 鲜红
    secondary: '#FF8888', // 次色 - 浅红
    glow: 'rgba(255, 68, 68, 0.6)', // 发光效果
    dark: '#AA0000' // 暗色
  },
  blue: {
    primary: '#44AAFF', // 主色 - 青蓝
    secondary: '#88CCFF', // 次色 - 浅蓝
    glow: 'rgba(68, 170, 255, 0.6)', // 发光效果
    dark: '#0066AA' // 暗色
  },
  neutral: {
    primary: '#FFD700', // 主色 - 金色
    secondary: '#FFEB99', // 次色 - 浅金
    glow: 'rgba(255, 215, 0, 0.6)', // 发光效果
    dark: '#CC9900' // 暗色
  }
}

// 模拟血量数据（后续从服务器获取）
// 键为车辆编号（如 "R3", "B7"），值为血量百分比
const mockHealthData = ref<Record<string, number>>({})
const interpolatedHealth = ref<Record<string, number>>({})
const HEALTH_LERP_SPEED = 6 // 每秒插值速度

// 初始化模拟血量（随机生成）
function initMockHealth() {
  const classes = ['R1', 'R2', 'R3', 'R4', 'R5', 'R7', 'B1', 'B2', 'B3', 'B4', 'B5', 'B7']
  classes.forEach((cls) => {
    const value = Math.random() * 0.6 + 0.4 // 40-100% 随机血量
    mockHealthData.value[cls] = value
    interpolatedHealth.value[cls] = value
  })
}

// 定时更新模拟血量（模拟战斗掉血）
function updateMockHealth() {
  Object.keys(mockHealthData.value).forEach((key) => {
    // 随机微小波动
    const change = (Math.random() - 0.5) * 0.02 // ±1% 波动
    mockHealthData.value[key] = Math.max(0.1, Math.min(1, mockHealthData.value[key] + change))
  })
}

function ensureHealthEntry(className: string): void {
  if (mockHealthData.value[className] === undefined) {
    mockHealthData.value[className] = 1
  }
  if (interpolatedHealth.value[className] === undefined) {
    interpolatedHealth.value[className] = mockHealthData.value[className]
  }
}

// 获取队伍配色
function getTeamColor(det: Detection) {
  if (det.team === 'red') return TEAM_COLORS.red
  if (det.team === 'blue') return TEAM_COLORS.blue
  return TEAM_COLORS.neutral
}

// 获取车辆血量（优先从真实数据，否则使用模拟数据）
function getHealth(className: string): number {
  ensureHealthEntry(className)
  return interpolatedHealth.value[className] || 1.0
}

// 计算两个边界框的中心距离
function getBboxDistance(bbox1: number[], bbox2: number[]): number {
  const center1X = (bbox1[0] + bbox1[2]) / 2
  const center1Y = (bbox1[1] + bbox1[3]) / 2
  const center2X = (bbox2[0] + bbox2[2]) / 2
  const center2Y = (bbox2[1] + bbox2[3]) / 2
  return Math.sqrt(Math.pow(center1X - center2X, 2) + Math.pow(center1Y - center2Y, 2))
}

// 关联车辆和装甲板检测结果
function associateVehiclesAndArmor(detections: Detection[]): VehicleInfo[] {
  // 1. 分离 car 和 armor 检测
  const carDetections = detections.filter((d) => d.class_name.toLowerCase() === 'car')
  const armorDetections = detections.filter(
    (d) => d.class_name.match(/^[RB][1-7]$/) // 匹配 R1-R7, B1-B7
  )

  console.log(`[关联] Car: ${carDetections.length}, Armor: ${armorDetections.length}`)

  const vehicles: VehicleInfo[] = []

  // 2. 为每个 car 匹配所有可能的 armor，选择置信度最高的
  carDetections.forEach((car) => {
    const candidateArmors: Array<{ armor: Detection; distance: number }> = []

    // 找到所有可能的装甲板候选（距离阈值可以设置）
    const maxDistance = 300 // 最大关联距离（像素）

    armorDetections.forEach((armor) => {
      const distance = getBboxDistance(car.bbox, armor.bbox)
      if (distance < maxDistance) {
        candidateArmors.push({ armor, distance })
      }
    })

    // 如果有多个候选，按置信度排序，选择最高的
    if (candidateArmors.length > 0) {
      // 先按距离筛选最近的几个（距离权重）
      candidateArmors.sort((a, b) => a.distance - b.distance)

      // 取距离最近的前3个候选
      const topCandidates = candidateArmors.slice(0, Math.min(3, candidateArmors.length))

      // 在这些候选中选择置信度最高的
      const bestArmor = topCandidates.reduce((best, current) => {
        return current.armor.confidence > best.armor.confidence ? current : best
      })

      vehicles.push({
        carBbox: car.bbox,
        vehicleNumber: bestArmor.armor.class_name,
        confidence: bestArmor.armor.confidence,
        team: bestArmor.armor.team || 'neutral',
        health: getHealth(bestArmor.armor.class_name)
      })

      console.log(
        `[关联] Car @ ${car.bbox} -> ${bestArmor.armor.class_name} ` +
          `(置信度: ${bestArmor.armor.confidence.toFixed(2)}, 距离: ${bestArmor.distance.toFixed(1)}, ` +
          `候选数: ${candidateArmors.length})`
      )
    } else {
      // 如果没有找到装甲板，使用默认值并显示 "UNKNOWN"
      vehicles.push({
        carBbox: car.bbox,
        vehicleNumber: 'UNKNOWN',
        confidence: car.confidence,
        team: 'neutral',
        health: 1.0
      })
      console.log(`[关联] Car @ ${car.bbox} -> 未匹配到装甲板，显示 UNKNOWN`)
    }
  })

  return vehicles
}

// 更新 Canvas 分辨率以匹配显示尺寸
function updateCanvasSize(): void {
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

  console.log(
    `[DetectionOverlay] Canvas 尺寸更新: ${canvas.width}x${canvas.height} (显示: ${displayWidth}x${displayHeight}, DPR: ${dpr})`
  )
}

// 绘制血量条：车辆编号 + 血条 + 圆角矩形容器
function drawHealthBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  health: number,
  colors: any,
  className: string
): void {
  // 布局参数
  const containerPadding = 10 // 容器内边距
  const containerRadius = 6 // 圆角半径
  const labelGap = 10 // 编号和血条的间距
  const skewOffset = 5 // 平行四边形的倾斜偏移量

  // 1. 测量车辆编号宽度（使用全局字体样式）
  ctx.font = '500 14px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  const labelWidth = ctx.measureText(className).width

  // 2. 计算血条和容器尺寸
  const barHeight = 12 // 血条高度（与 StatusBar 一致）
  const barWidth = 100 // 固定血条宽度

  // 容器总宽度 = 左边距 + 编号宽度 + 间距 + 血条宽度 + 斜切偏移 + 右边距
  const containerWidth =
    containerPadding + labelWidth + labelGap + barWidth + skewOffset + containerPadding
  const containerHeight = barHeight + containerPadding * 2

  const containerX = x
  const containerY = y

  // 3. 绘制圆角矩形容器
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(containerX + containerRadius, containerY)
  ctx.lineTo(containerX + containerWidth - containerRadius, containerY)
  ctx.arcTo(
    containerX + containerWidth,
    containerY,
    containerX + containerWidth,
    containerY + containerRadius,
    containerRadius
  )
  ctx.lineTo(containerX + containerWidth, containerY + containerHeight - containerRadius)
  ctx.arcTo(
    containerX + containerWidth,
    containerY + containerHeight,
    containerX + containerWidth - containerRadius,
    containerY + containerHeight,
    containerRadius
  )
  ctx.lineTo(containerX + containerRadius, containerY + containerHeight)
  ctx.arcTo(
    containerX,
    containerY + containerHeight,
    containerX,
    containerY + containerHeight - containerRadius,
    containerRadius
  )
  ctx.lineTo(containerX, containerY + containerRadius)
  ctx.arcTo(containerX, containerY, containerX + containerRadius, containerY, containerRadius)
  ctx.closePath()

  // 容器背景（磨砂玻璃效果）
  ctx.fillStyle = 'rgba(25, 28, 38, 0.8)'
  ctx.fill()

  // 容器边框
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)'
  ctx.lineWidth = 1
  ctx.stroke()

  ctx.restore()

  // 4. 绘制车辆编号（左侧）
  const labelX = containerX + containerPadding
  const labelY = containerY + containerHeight / 2

  ctx.fillStyle = '#ffffff' // 白色文字
  ctx.font = '500 14px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(className, labelX, labelY)

  // 5. 绘制血量条（右侧，平行四边形样式）
  // 血条起始位置（在容器内部）
  const barX = containerX + containerPadding + labelWidth + labelGap
  const barY = containerY + containerPadding

  // 使用路径绘制平行四边形背景（不使用 transform）
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(barX + skewOffset, barY) // 左上角
  ctx.lineTo(barX + barWidth + skewOffset, barY) // 右上角
  ctx.lineTo(barX + barWidth, barY + barHeight) // 右下角
  ctx.lineTo(barX, barY + barHeight) // 左下角
  ctx.closePath()

  ctx.fillStyle = 'rgba(255, 255, 255, 0.1)'
  ctx.fill()

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.restore()

  // 6. 绘制血量填充（平行四边形）
  const fillWidth = barWidth * health

  // 根据队伍选择颜色
  let fillColor: string
  let glowColor: string

  if (colors.primary === '#FF4444') {
    // 红方 - 纯红色
    fillColor = '#ef4444'
    glowColor = 'rgba(239, 68, 68, 0.8)'
  } else if (colors.primary === '#44AAFF') {
    // 蓝方 - 纯蓝色
    fillColor = '#3b82f6'
    glowColor = 'rgba(59, 130, 246, 0.8)'
  } else {
    // 中立 - 纯黄色
    fillColor = '#f59e0b'
    glowColor = 'rgba(245, 158, 11, 0.8)'
  }

  ctx.save()
  ctx.beginPath()
  ctx.moveTo(barX + skewOffset, barY)
  ctx.lineTo(barX + fillWidth + skewOffset, barY)
  ctx.lineTo(barX + fillWidth, barY + barHeight)
  ctx.lineTo(barX, barY + barHeight)
  ctx.closePath()

  ctx.fillStyle = fillColor
  ctx.fill()

  // 发光效果
  ctx.shadowColor = glowColor
  ctx.shadowBlur = 10
  ctx.fill()
  ctx.shadowBlur = 0

  ctx.restore()
}

// 绘制简化的定位标记（取代原来的边界框）
function drawLocationMarker(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  colors: any
): void {
  const size = 8

  // 绘制十字准星
  ctx.strokeStyle = colors.primary
  ctx.lineWidth = 2
  ctx.shadowColor = colors.glow
  ctx.shadowBlur = 6

  ctx.beginPath()
  ctx.moveTo(x - size, y)
  ctx.lineTo(x + size, y)
  ctx.moveTo(x, y - size)
  ctx.lineTo(x, y + size)
  ctx.stroke()

  // 中心点
  ctx.fillStyle = colors.primary
  ctx.beginPath()
  ctx.arc(x, y, 3, 0, 2 * Math.PI)
  ctx.fill()

  ctx.shadowBlur = 0
}

function drawDetections(): void {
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

  // 关联车辆和装甲板
  const vehicles = associateVehiclesAndArmor(props.detections)

  console.log(`[绘制] 共 ${vehicles.length} 辆车辆`)

  // 绘制每辆车
  vehicles.forEach((vehicle) => {
    // 将检测框坐标从视频分辨率缩放到显示尺寸
    const [x1_orig, y1_orig, x2_orig, y2_orig] = vehicle.carBbox
    const x1 = x1_orig * scaleX
    const y1 = y1_orig * scaleY
    const x2 = x2_orig * scaleX
    const y2 = y2_orig * scaleY

    const centerX = (x1 + x2) / 2
    const centerY = (y1 + y2) / 2
    const boxWidth = x2 - x1

    // 根据队伍获取颜色
    const colors =
      vehicle.team === 'red'
        ? TEAM_COLORS.red
        : vehicle.team === 'blue'
          ? TEAM_COLORS.blue
          : TEAM_COLORS.neutral

    // 血量条尺寸（固定高度 12px，与超电条一致；合理的总宽度）
    const barHeight = 12
    const barWidth = 180 // 合理的总宽度（编号约30px + 间距8px + 血条约140px）
    const barX = centerX - barWidth / 2 // 居中显示
    const barY = y1 - barHeight - 15 // 在目标上方

    // 绘制血量条（包含编号）
    drawHealthBar(
      ctx,
      barX,
      barY,
      barWidth,
      barHeight,
      vehicle.health,
      colors,
      vehicle.vehicleNumber
    )

    // 绘制定位标记（目标中心）
    drawLocationMarker(ctx, centerX, centerY, colors)

    // 绘制连接线（从血量条到目标中心）
    ctx.strokeStyle = colors.primary
    ctx.lineWidth = 1
    ctx.setLineDash([5, 5]) // 虚线
    ctx.globalAlpha = 0.5
    ctx.beginPath()
    ctx.moveTo(centerX, barY + barHeight)
    ctx.lineTo(centerX, centerY - 8)
    ctx.stroke()
    ctx.setLineDash([]) // 恢复实线
    ctx.globalAlpha = 1.0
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

// 血量更新定时器
let healthUpdateTimer: number | null = null
let healthAnimationFrame: number | null = null
let lastHealthFrameTime = 0

function stepHealthInterpolation(timestamp: number): void {
  if (!lastHealthFrameTime) {
    lastHealthFrameTime = timestamp
  }
  const deltaSeconds = (timestamp - lastHealthFrameTime) / 1000
  lastHealthFrameTime = timestamp

  const smoothing = Math.min(1, deltaSeconds * HEALTH_LERP_SPEED)
  let changed = false

  for (const key of Object.keys(mockHealthData.value)) {
    ensureHealthEntry(key)
    const target = mockHealthData.value[key]
    const current = interpolatedHealth.value[key] ?? target
    const next = current + (target - current) * smoothing
    if (Math.abs(next - current) > 0.0005) {
      interpolatedHealth.value[key] = next
      changed = true
    } else if (interpolatedHealth.value[key] !== target) {
      interpolatedHealth.value[key] = target
      changed = true
    }
  }

  if (changed) {
    drawDetections()
  }

  healthAnimationFrame = window.requestAnimationFrame(stepHealthInterpolation)
}

// 初始化
onMounted(() => {
  // 初始化模拟血量
  initMockHealth()

  updateCanvasSize()
  drawDetections()

  // 监听窗口大小变化
  window.addEventListener('resize', () => {
    updateCanvasSize()
    drawDetections()
  })

  // 启动血量更新定时器（每 100ms 更新一次，模拟实时变化）
  healthUpdateTimer = window.setInterval(() => {
    updateMockHealth()
  }, 100)

  healthAnimationFrame = window.requestAnimationFrame(stepHealthInterpolation)
})

onUnmounted(() => {
  window.removeEventListener('resize', updateCanvasSize)

  // 清理定时器
  if (healthUpdateTimer !== null) {
    clearInterval(healthUpdateTimer)
    healthUpdateTimer = null
  }
  if (healthAnimationFrame !== null) {
    cancelAnimationFrame(healthAnimationFrame)
    healthAnimationFrame = null
    lastHealthFrameTime = 0
  }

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

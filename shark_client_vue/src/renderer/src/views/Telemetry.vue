<script setup lang="ts">
import { ref, reactive, onMounted, onUnmounted } from 'vue'

type Team = 'red' | 'blue'
type Robot = { id: string; team: Team; x: number; y: number; hp: number }

const mapPanel = ref<HTMLDivElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)
let ctx: CanvasRenderingContext2D | null = null

const robots = reactive<Robot[]>([])
const selectedId = ref<string | null>(null)
const simRunning = ref(true)
let rafHandle: number | null = null
let simInterval: any = null
let resizeObserver: ResizeObserver | null = null

// 初始化示例机器人（双方各6台：1,2,3,4,6,7）
function initSampleRobots() {
  robots.splice(0, robots.length)
  const ids = ['1', '2', '3', '4', '6', '7']
  // 红队
  ids.forEach((id) => {
    robots.push({
      id: `R${id}`,
      team: 'red',
      x: Math.random() * 40 + 5, // 初始位置在左半边
      y: Math.random() * 80 + 10,
      hp: Math.floor(60 + Math.random() * 40)
    })
  })
  // 蓝队
  ids.forEach((id) => {
    robots.push({
      id: `B${id}`,
      team: 'blue',
      x: Math.random() * 40 + 55, // 初始位置在右半边
      y: Math.random() * 80 + 10,
      hp: Math.floor(60 + Math.random() * 40)
    })
  })
}

// 模拟机器人移动和状态变化
function simulateStep() {
  for (const r of robots) {
    r.x = Math.max(0, Math.min(100, r.x + (Math.random() - 0.5) * 3))
    r.y = Math.max(0, Math.min(100, r.y + (Math.random() - 0.5) * 3))
    r.hp = Math.max(0, Math.min(100, r.hp + Math.floor((Math.random() - 0.52) * 2)))
  }
}

const startSimulation = () => {
  if (simInterval) clearInterval(simInterval)
  simRunning.value = true
  simInterval = setInterval(simulateStep, 500)
}

const stopSimulation = () => {
  if (simInterval) clearInterval(simInterval)
  simInterval = null
  simRunning.value = false
}

const toggleSim = () => (simRunning.value ? stopSimulation() : startSimulation())

const selectRobot = (id: string) => (selectedId.value = id)

// 设置 Canvas 尺寸以匹配其显示尺寸，并考虑设备像素比
const resizeCanvas = () => {
  const cvs = canvas.value
  const panel = mapPanel.value
  if (!cvs || !panel || !ctx) return

  const { width, height } = panel.getBoundingClientRect()
  const dpr = window.devicePixelRatio || 1
  
  // 使用整数尺寸以避免亚像素问题
  const displayWidth = Math.round(width)
  const displayHeight = Math.round(height)

  cvs.width = displayWidth * dpr
  cvs.height = displayHeight * dpr
  
  // 使用 setTransform 替代 scale 以避免累积缩放
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
}

// 绘制循环
const draw = () => {
  if (!ctx || !canvas.value) {
    rafHandle = requestAnimationFrame(draw)
    return
  }
  const { width, height } = canvas.value.getBoundingClientRect()
  ctx.clearRect(0, 0, width, height)

  // 绘制背景和网格
  ctx.fillStyle = '#061226'
  ctx.fillRect(0, 0, width, height)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)'
  ctx.lineWidth = 1
  for (let i = 0; i < 10; i++) {
    ctx.beginPath()
    ctx.moveTo((i / 10) * width, 0)
    ctx.lineTo((i / 10) * width, height)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(0, (i / 10) * height)
    ctx.lineTo(width, (i / 10) * height)
    ctx.stroke()
  }

  // 绘制机器人
  robots.forEach((robot) => {
    const px = (robot.x / 100) * width
    const py = (robot.y / 100) * height
    const isSelected = selectedId.value === robot.id
    const radius = isSelected ? 8 : 6

    // 绘制机器人点
    ctx.beginPath()
    ctx.fillStyle = robot.team === 'red' ? '#f87171' : '#60a5fa'
    ctx.arc(px, py, radius, 0, Math.PI * 2)
    ctx.fill()

    // 绘制跟随标签
    const labelText = `${robot.id} | ${robot.hp}%`
    ctx.font = 'bold 11px Arial'
    const textMetrics = ctx.measureText(labelText)
    const labelWidth = textMetrics.width + 10
    const labelHeight = 18
    const labelX = px + radius + 4
    const labelY = py - labelHeight / 2

    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)'
    ctx.fillRect(labelX, labelY, labelWidth, labelHeight)
    ctx.fillStyle = robot.team === 'red' ? '#fecaca' : '#bfdbfe'
    ctx.textBaseline = 'middle'
    ctx.fillText(labelText, labelX + 5, py)
  })

  rafHandle = requestAnimationFrame(draw)
}

onMounted(() => {
  if (canvas.value) {
    ctx = canvas.value.getContext('2d')
    resizeCanvas()
    resizeObserver = new ResizeObserver(resizeCanvas)
    resizeObserver.observe(canvas.value)
  }
  initSampleRobots()
  startSimulation()
  draw()
})

onUnmounted(() => {
  if (rafHandle) cancelAnimationFrame(rafHandle)
  stopSimulation()
  if (resizeObserver && canvas.value) {
    resizeObserver.unobserve(canvas.value)
  }
})
</script>

<template>
  <div class="telemetry-root" ref="root">
    <div class="map-panel" ref="mapPanel">
      <canvas ref="canvas"></canvas>

      <div class="legend">
        <div class="legend-item"><span class="dot red"></span> 红队</div>
        <div class="legend-item"><span class="dot blue"></span> 蓝队</div>
      </div>

      <div class="floating-info">
        <div class="controls">
          <button @click="toggleSim">{{ simRunning ? '停止模拟' : '启动模拟' }}</button>
        </div>
        <div class="list">
          <div
            v-for="r in robots"
            :key="r.id"
            :class="{ 'robot-row': true, selected: selectedId === r.id }"
            @click="selectRobot(r.id)"
          >
            <span class="badge" :class="r.team">{{ r.id }}</span>
            <div class="meta">
              <span>HP: {{ r.hp }}%</span>
              <span>Pos: ({{ r.x.toFixed(1) }}, {{ r.y.toFixed(1) }})</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.telemetry-root {
  width: 100%;
  height: 100%;
}
.map-panel {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
}
canvas {
  display: block;
  width: 100%;
  height: 100%;
}
.legend {
  position: absolute;
  left: 12px;
  top: 12px;
  display: flex;
  gap: 8px;
  z-index: 20;
}
.legend-item {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  background: rgba(0, 0, 0, 0.36);
  border-radius: 6px;
  font-size: 13px;
  color: #dbeafe;
}
.dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
}
.dot.red {
  background: #f87171;
}
.dot.blue {
  background: #60a5fa;
}
.floating-info {
  position: absolute;
  right: 12px;
  top: 12px;
  width: 280px;
  max-height: calc(100% - 24px);
  background: rgba(8, 12, 20, 0.6);
  border-radius: 8px;
  padding: 10px;
  overflow: auto;
  z-index: 30;
  border: 1px solid rgba(255, 255, 255, 0.04);
}
.controls {
  display: flex;
  gap: 8px;
  margin-bottom: 8px;
}
.controls button {
  padding: 6px 10px;
  border-radius: 6px;
  border: none;
  background: #1f2937;
  color: #fff;
  cursor: pointer;
}
.list {
  margin-top: 4px;
}
.robot-row {
  display: flex;
  gap: 10px;
  align-items: center;
  padding: 6px;
  border-radius: 6px;
  margin-bottom: 6px;
  background: rgba(255, 255, 255, 0.02);
  cursor: pointer;
}
.robot-row.selected {
  background: linear-gradient(90deg, rgba(59, 130, 246, 0.14), rgba(244, 63, 94, 0.06));
}
.badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 28px;
  border-radius: 6px;
  color: #fff;
  font-weight: 600;
  flex-shrink: 0;
}
.badge.red {
  background: #f87171;
}
.badge.blue {
  background: #60a5fa;
}
.meta {
  display: flex;
  flex-direction: column;
  font-size: 12px;
  color: #cbd5e1;
  gap: 2px;
}
</style>

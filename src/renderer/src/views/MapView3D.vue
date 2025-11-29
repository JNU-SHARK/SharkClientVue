<template>
  <div class="map-view-3d">
    <!-- 顶部标题栏 -->
    <div class="view-header">
      <h1 class="view-title">
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
        >
          <path
            d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"
          ></path>
          <polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline>
          <line x1="12" y1="22.08" x2="12" y2="12"></line>
        </svg>
        RoboMaster 2026 赛场地图
      </h1>
      <button class="back-button" title="返回Dashboard" @click="goBack">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
        >
          <line x1="19" y1="12" x2="5" y2="12"></line>
          <polyline points="12 19 5 12 12 5"></polyline>
        </svg>
        返回
      </button>
    </div>

    <!-- 3D Canvas容器 -->
    <div ref="canvasContainer" class="canvas-container"></div>

    <!-- 控制面板 - 使用 HudPanel -->
    <HudPanel
      title="3D 地图设置"
      :initial-style="{
        top: '80px',
        right: '20px',
        width: '300px',
        height: '500px',
        minWidth: '280px',
        minHeight: '300px',
        maxWidth: '450px',
        maxHeight: '800px'
      }"
      :resizable="true"
    >
      <div class="panel-scroll-content">
        <div class="control-section">
          <h3 class="section-title">相机控制</h3>
          <div class="control-item">
            <label>旋转速度</label>
            <input
              v-model.number="controls.rotationSpeed"
              type="range"
              min="0"
              max="2"
              step="0.1"
              class="slider"
            />
            <span class="value">{{ controls.rotationSpeed.toFixed(1) }}</span>
          </div>
          <div class="control-item">
            <label>缩放速度</label>
            <input
              v-model.number="controls.zoomSpeed"
              type="range"
              min="0.5"
              max="3"
              step="0.1"
              class="slider"
            />
            <span class="value">{{ controls.zoomSpeed.toFixed(1) }}</span>
          </div>
          <button class="control-button" @click="resetCamera">重置相机</button>
        </div>

        <div class="control-section">
          <h3 class="section-title">场景设置</h3>
          <div class="control-item toggle-item">
            <label class="toggle-label">
              <input
                v-model="sceneSettings.showGrid"
                type="checkbox"
                class="toggle-input"
                @change="toggleGrid"
              />
              <span class="toggle-switch"></span>
              <span class="toggle-text">显示网格</span>
            </label>
          </div>
          <div class="control-item toggle-item">
            <label class="toggle-label">
              <input
                v-model="sceneSettings.showAxes"
                type="checkbox"
                class="toggle-input"
                @change="toggleAxes"
              />
              <span class="toggle-switch"></span>
              <span class="toggle-text">显示坐标轴</span>
            </label>
          </div>
          <div class="control-item toggle-item">
            <label class="toggle-label">
              <input
                v-model="sceneSettings.autoRotate"
                type="checkbox"
                class="toggle-input"
                @change="toggleAutoRotate"
              />
              <span class="toggle-switch"></span>
              <span class="toggle-text">自动旋转</span>
            </label>
          </div>
          <div class="control-item toggle-item">
            <label class="toggle-label">
              <input
                v-model="sceneSettings.showBoundingBox"
                type="checkbox"
                class="toggle-input"
                @change="toggleBoundingBox"
              />
              <span class="toggle-switch"></span>
              <span class="toggle-text">显示包络框</span>
            </label>
          </div>
        </div>

        <!-- 射线扫描设置 -->
        <div class="control-section">
          <h3 class="section-title">场地表面扫描</h3>
          <div class="control-item">
            <label>射线密度</label>
            <input
              v-model.number="raycasterSettings.rayDensity"
              type="range"
              min="5"
              max="100"
              step="5"
              class="slider"
            />
            <span class="value">{{ raycasterSettings.rayDensity }}</span>
          </div>
          <div class="control-item">
            <label>扫描高度</label>
            <input
              v-model.number="raycasterSettings.scanHeight"
              type="range"
              min="5"
              max="50"
              step="1"
              class="slider"
            />
            <span class="value">{{ raycasterSettings.scanHeight }}m</span>
          </div>
          <div class="control-item">
            <label>高度阈值</label>
            <input
              v-model.number="raycasterSettings.heightThreshold"
              type="range"
              min="0"
              max="5"
              step="0.1"
              class="slider"
            />
            <span class="value">{{ raycasterSettings.heightThreshold.toFixed(1) }}m</span>
          </div>
          <div class="control-item toggle-item">
            <label class="toggle-label">
              <input
                v-model="raycasterSettings.showHitPoints"
                type="checkbox"
                class="toggle-input"
                @change="updateSurfaceVisualization"
              />
              <span class="toggle-switch"></span>
              <span class="toggle-text">显示击中点</span>
            </label>
          </div>
          <div class="control-item toggle-item">
            <label class="toggle-label">
              <input
                v-model="raycasterSettings.showContour"
                type="checkbox"
                class="toggle-input"
                @change="updateSurfaceVisualization"
              />
              <span class="toggle-switch"></span>
              <span class="toggle-text">显示轮廓线</span>
            </label>
          </div>
          <div class="control-item toggle-item">
            <label class="toggle-label">
              <input
                v-model="raycasterSettings.showSurfaceMesh"
                type="checkbox"
                class="toggle-input"
                @change="updateSurfaceVisualization"
              />
              <span class="toggle-switch"></span>
              <span class="toggle-text">显示表面网格</span>
            </label>
          </div>
          <button class="control-button scan-btn" :disabled="isScanning" @click="performRayScan">
            <span v-if="isScanning">扫描中...</span>
            <span v-else>开始扫描</span>
          </button>
          <button class="control-button clear-btn" @click="clearScanResults">清除结果</button>
          <div v-if="scanStats.hitCount > 0" class="scan-stats">
            <div class="stat-item">
              <span class="stat-label">击中点数:</span>
              <span class="stat-value">{{ scanStats.hitCount }}</span>
            </div>
            <div class="stat-item">
              <span class="stat-label">表面高度范围:</span>
              <span class="stat-value"
                >{{ scanStats.minHeight.toFixed(2) }} ~ {{ scanStats.maxHeight.toFixed(2) }}m</span
              >
            </div>
          </div>
        </div>

        <!-- 围墙设置 -->
        <div class="control-section">
          <h3 class="section-title">有效比赛区域围墙</h3>
          <div class="control-item toggle-item">
            <label class="toggle-label">
              <input
                v-model="boundarySettings.enabled"
                type="checkbox"
                class="toggle-input"
                @change="toggleBoundary"
              />
              <span class="toggle-switch"></span>
              <span class="toggle-text">显示围墙</span>
            </label>
          </div>
          <div v-if="boundarySettings.enabled" class="boundary-controls">
            <div class="control-item">
              <label>围墙高度</label>
              <input
                v-model.number="boundarySettings.wallHeight"
                type="range"
                min="0.5"
                max="5"
                step="0.1"
                class="slider"
                @input="updateBoundaryWalls"
              />
              <span class="value">{{ boundarySettings.wallHeight.toFixed(1) }}m</span>
            </div>
            <div class="control-item">
              <label>透明度</label>
              <input
                v-model.number="boundarySettings.wallOpacity"
                type="range"
                min="0.1"
                max="1"
                step="0.1"
                class="slider"
                @input="updateBoundaryWalls"
              />
              <span class="value">{{ (boundarySettings.wallOpacity * 100).toFixed(0) }}%</span>
            </div>
            <div class="control-item">
              <label>围墙颜色</label>
              <input
                v-model="boundarySettings.wallColor"
                type="color"
                class="color-picker"
                @input="updateBoundaryWalls"
              />
              <span class="value">{{ boundarySettings.wallColor }}</span>
            </div>
            <div class="control-item toggle-item">
              <label class="toggle-label">
                <input
                  v-model="boundarySettings.showCornerHandles"
                  type="checkbox"
                  class="toggle-input"
                  @change="updateCornerHandles"
                />
                <span class="toggle-switch"></span>
                <span class="toggle-text">显示角落控制点</span>
              </label>
            </div>
            <button
              class="control-button"
              :class="{ 'edit-active': isEditingBoundary }"
              @click="toggleBoundaryEditMode"
            >
              {{ isEditingBoundary ? '退出编辑模式' : '编辑围墙位置' }}
            </button>
            <div v-if="isEditingBoundary" class="edit-hint">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
              >
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="12" y1="8" x2="12" y2="12"></line>
                <line x1="12" y1="16" x2="12.01" y2="16"></line>
              </svg>
              <span>拖动角落球体调整围墙位置</span>
            </div>
            <div class="button-group">
              <button class="control-button secondary-btn" @click="autoFitBoundary">
                自动适配
              </button>
              <button class="control-button secondary-btn" @click="resetBoundaryCorners">
                重置
              </button>
            </div>

            <!-- 场地边界尺寸调整 -->
            <div class="boundary-size-panel">
              <div class="panel-header" @click="showBoundarySizePanel = !showBoundarySizePanel">
                <span class="panel-title">场地边界尺寸</span>
                <svg
                  class="expand-icon"
                  :class="{ expanded: showBoundarySizePanel }"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                >
                  <polyline points="6 9 12 15 18 9"></polyline>
                </svg>
              </div>
              <div v-if="showBoundarySizePanel" class="panel-content">
                <!-- 快捷尺寸按钮 -->
                <div class="size-presets">
                  <button class="preset-btn" @click="setBoundarySize('model')">包络尺寸</button>
                  <button class="preset-btn" @click="setBoundarySize('rmuc')">RMUC 标准</button>
                  <button class="preset-btn" @click="setBoundarySize('custom')">自定义</button>
                </div>

                <!-- 整体尺寸调整 -->
                <div class="size-controls">
                  <div class="size-row">
                    <label>宽度 (X轴)</label>
                    <div class="input-group">
                      <input
                        v-model.number="boundarySize.width"
                        type="number"
                        step="0.5"
                        class="number-input"
                        @input="applyBoundarySize"
                      />
                      <span class="unit">m</span>
                    </div>
                  </div>
                  <div class="size-row">
                    <label>长度 (Z轴)</label>
                    <div class="input-group">
                      <input
                        v-model.number="boundarySize.length"
                        type="number"
                        step="0.5"
                        class="number-input"
                        @input="applyBoundarySize"
                      />
                      <span class="unit">m</span>
                    </div>
                  </div>
                  <div class="size-row">
                    <label>中心点 X</label>
                    <div class="input-group">
                      <input
                        v-model.number="boundarySize.centerX"
                        type="number"
                        step="0.1"
                        class="number-input"
                        @input="applyBoundarySize"
                      />
                      <span class="unit">m</span>
                    </div>
                  </div>
                  <div class="size-row">
                    <label>中心点 Z</label>
                    <div class="input-group">
                      <input
                        v-model.number="boundarySize.centerZ"
                        type="number"
                        step="0.1"
                        class="number-input"
                        @input="applyBoundarySize"
                      />
                      <span class="unit">m</span>
                    </div>
                  </div>
                </div>

                <!-- 边距调整 -->
                <div class="margin-control">
                  <label>边距偏移</label>
                  <input
                    v-model.number="boundarySize.margin"
                    type="range"
                    min="-2"
                    max="5"
                    step="0.1"
                    class="slider"
                    @input="applyBoundaryMargin"
                  />
                  <span class="value">{{ boundarySize.margin.toFixed(1) }}m</span>
                </div>
              </div>
            </div>

            <!-- 角落坐标详细编辑 -->
            <div class="corners-detail-panel">
              <div class="panel-header" @click="showCornersDetail = !showCornersDetail">
                <span class="panel-title">角落坐标详细</span>
                <svg
                  class="expand-icon"
                  :class="{ expanded: showCornersDetail }"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                >
                  <polyline points="6 9 12 15 18 9"></polyline>
                </svg>
              </div>
              <div v-if="showCornersDetail" class="panel-content">
                <div
                  v-for="(corner, index) in boundarySettings.corners"
                  :key="index"
                  class="corner-edit-item"
                >
                  <div class="corner-header">
                    <span class="corner-name">角落 {{ index + 1 }}</span>
                    <span class="corner-pos">{{ getCornerPositionName(index) }}</span>
                  </div>
                  <div class="corner-inputs">
                    <div class="coord-input">
                      <label>X</label>
                      <input
                        v-model.number="corner.x"
                        type="number"
                        step="0.1"
                        class="number-input small"
                        @input="onCornerInputChange"
                      />
                    </div>
                    <div class="coord-input">
                      <label>Z</label>
                      <input
                        v-model.number="corner.z"
                        type="number"
                        step="0.1"
                        class="number-input small"
                        @input="onCornerInputChange"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="control-section">
          <h3 class="section-title">模型变换</h3>
          <div class="control-item">
            <label>旋转 X</label>
            <input
              v-model.number="modelTransform.rotationX"
              type="range"
              min="-180"
              max="180"
              step="1"
              class="slider"
              @input="updateModelTransform"
            />
            <span class="value">{{ modelTransform.rotationX }}°</span>
          </div>
          <div class="control-item">
            <label>旋转 Y</label>
            <input
              v-model.number="modelTransform.rotationY"
              type="range"
              min="-180"
              max="180"
              step="1"
              class="slider"
              @input="updateModelTransform"
            />
            <span class="value">{{ modelTransform.rotationY }}°</span>
          </div>
          <div class="control-item">
            <label>旋转 Z</label>
            <input
              v-model.number="modelTransform.rotationZ"
              type="range"
              min="-180"
              max="180"
              step="1"
              class="slider"
              @input="updateModelTransform"
            />
            <span class="value">{{ modelTransform.rotationZ }}°</span>
          </div>
          <div class="control-item">
            <label>平移 X</label>
            <input
              v-model.number="modelTransform.positionX"
              type="range"
              min="-20"
              max="20"
              step="0.1"
              class="slider"
              @input="updateModelTransform"
            />
            <span class="value">{{ modelTransform.positionX.toFixed(1) }}</span>
          </div>
          <div class="control-item">
            <label>平移 Y</label>
            <input
              v-model.number="modelTransform.positionY"
              type="range"
              min="-20"
              max="20"
              step="0.1"
              class="slider"
              @input="updateModelTransform"
            />
            <span class="value">{{ modelTransform.positionY.toFixed(1) }}</span>
          </div>
          <div class="control-item">
            <label>平移 Z</label>
            <input
              v-model.number="modelTransform.positionZ"
              type="range"
              min="-20"
              max="20"
              step="0.1"
              class="slider"
              @input="updateModelTransform"
            />
            <span class="value">{{ modelTransform.positionZ.toFixed(1) }}</span>
          </div>
          <button class="control-button" @click="resetModelTransform">重置变换</button>
        </div>

        <div class="info-panel">
          <div class="info-item">
            <span class="info-label">加载状态:</span>
            <span class="info-value" :class="loadingStatusClass">{{ loadingStatus }}</span>
          </div>
          <div class="info-item">
            <span class="info-label">FPS:</span>
            <span class="info-value">{{ currentFPS }}</span>
          </div>
        </div>
      </div>
    </HudPanel>

    <!-- 加载提示 -->
    <Transition name="fade">
      <div v-if="isLoading" class="loading-overlay">
        <div class="loading-spinner"></div>
        <p class="loading-text">{{ loadingMessage }}</p>
      </div>
    </Transition>

    <!-- 错误提示 -->
    <Transition name="fade">
      <div v-if="errorMessage" class="error-overlay">
        <div class="error-box">
          <svg
            width="48"
            height="48"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          >
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="12" y1="8" x2="12" y2="12"></line>
            <line x1="12" y1="16" x2="12.01" y2="16"></line>
          </svg>
          <h3>加载失败</h3>
          <p>{{ errorMessage }}</p>
          <button class="retry-button" @click="retryLoad">重试</button>
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import HudPanel from '../components/HudPanel.vue'

// ==================== 状态管理 ====================
const canvasContainer = ref<HTMLDivElement | null>(null)
const isLoading = ref(true)
const loadingMessage = ref('正在初始化3D场景...')
const loadingStatus = ref('未加载')
const errorMessage = ref('')
const currentFPS = ref(0)

// 控制参数
const controls = ref({
  rotationSpeed: 1.0,
  zoomSpeed: 1.0
})

const sceneSettings = ref({
  showGrid: true,
  showAxes: true,
  autoRotate: false,
  showBoundingBox: false
})

const modelTransform = ref({
  rotationX: -90, // 初始旋转（度）
  rotationY: 0,
  rotationZ: 0,
  positionX: 0,
  positionY: 0,
  positionZ: 0
})

// 射线扫描设置
const raycasterSettings = ref({
  rayDensity: 30, // 每个方向的射线数量
  scanHeight: 20, // 扫描起始高度
  heightThreshold: 0.5, // 高度变化阈值，用于识别边界
  showHitPoints: true,
  showContour: true,
  showSurfaceMesh: false
})

const isScanning = ref(false)
const scanStats = ref({
  hitCount: 0,
  minHeight: 0,
  maxHeight: 0
})

// 围墙设置
const boundarySettings = ref({
  enabled: false,
  wallHeight: 2.0, // 围墙高度
  wallOpacity: 0.5, // 围墙透明度
  wallColor: '#3b82f6', // 围墙颜色
  showCornerHandles: true, // 显示角落控制点
  corners: [
    { x: -10, z: -6 }, // 左下角
    { x: 10, z: -6 }, // 右下角
    { x: 10, z: 6 }, // 右上角
    { x: -10, z: 6 } // 左上角
  ] as { x: number; z: number }[]
})

// 场地边界尺寸控制
const boundarySize = ref({
  width: 20, // X 轴宽度
  length: 12, // Z 轴长度
  centerX: 0, // 中心点 X
  centerZ: 0, // 中心点 Z
  margin: 0 // 边距偏移
})

// 面板展开状态
const showBoundarySizePanel = ref(false)
const showCornersDetail = ref(false)

// 拖动状态
const isDraggingCorner = ref(false)
const draggedCornerIndex = ref(-1)
const isEditingBoundary = ref(false)

const loadingStatusClass = ref('status-pending')

// ==================== Three.js 对象 ====================
let scene: THREE.Scene
let camera: THREE.PerspectiveCamera
let renderer: THREE.WebGLRenderer
let orbitControls: OrbitControls
let model: THREE.Group | null = null
let gridHelper: THREE.GridHelper | null = null
let axesHelper: THREE.AxesHelper | null = null
let boundingBoxHelper: THREE.BoxHelper | null = null
let animationFrameId: number | null = null

// 射线扫描相关对象
let raycaster: THREE.Raycaster
let hitPointsGroup: THREE.Group | null = null
let contourLinesGroup: THREE.Group | null = null
let surfaceMeshGroup: THREE.Group | null = null
let scanHitPoints: THREE.Vector3[] = []

// 围墙相关对象
let boundaryWallGroup: THREE.Group | null = null
let cornerHandlesGroup: THREE.Group | null = null
let cornerSpheres: THREE.Mesh[] = []
let groundPlane: THREE.Mesh | null = null

// FPS 计算
let lastTime = performance.now()
let frameCount = 0

// ==================== 初始化 Three.js 场景 ====================
function initScene(): void {
  if (!canvasContainer.value) return

  // 创建场景
  scene = new THREE.Scene()
  scene.background = new THREE.Color(0x0a0e1a)
  scene.fog = new THREE.Fog(0x0a0e1a, 50, 200)

  // 创建相机
  const width = canvasContainer.value.clientWidth
  const height = canvasContainer.value.clientHeight
  camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 1000)
  camera.position.set(15, 12, 15)
  camera.lookAt(0, 0, 0)

  // 创建渲染器
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setSize(width, height)
  renderer.setPixelRatio(window.devicePixelRatio)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.0
  canvasContainer.value.appendChild(renderer.domElement)

  // 创建轨道控制器
  orbitControls = new OrbitControls(camera, renderer.domElement)
  orbitControls.enableDamping = true
  orbitControls.dampingFactor = 0.05
  orbitControls.minDistance = 5
  orbitControls.maxDistance = 50
  orbitControls.maxPolarAngle = Math.PI / 2

  // 添加光源
  addLights()

  // 添加辅助对象
  if (sceneSettings.value.showGrid) {
    addGrid()
  }
  if (sceneSettings.value.showAxes) {
    addAxes()
  }

  // 监听窗口大小变化
  window.addEventListener('resize', handleResize)
}

// ==================== 添加光源 ====================
function addLights(): void {
  // 环境光
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.6)
  scene.add(ambientLight)

  // 主光源（模拟太阳光）
  const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8)
  directionalLight.position.set(10, 20, 10)
  directionalLight.castShadow = true
  directionalLight.shadow.camera.left = -20
  directionalLight.shadow.camera.right = 20
  directionalLight.shadow.camera.top = 20
  directionalLight.shadow.camera.bottom = -20
  directionalLight.shadow.mapSize.width = 2048
  directionalLight.shadow.mapSize.height = 2048
  scene.add(directionalLight)

  // 补光
  const fillLight = new THREE.DirectionalLight(0x4080ff, 0.3)
  fillLight.position.set(-10, 5, -10)
  scene.add(fillLight)

  // 点光源（增加氛围）
  const pointLight1 = new THREE.PointLight(0xff4040, 0.5, 30)
  pointLight1.position.set(-8, 2, -8)
  scene.add(pointLight1)

  const pointLight2 = new THREE.PointLight(0x4040ff, 0.5, 30)
  pointLight2.position.set(8, 2, 8)
  scene.add(pointLight2)
}

// ==================== 添加辅助对象 ====================
function addGrid(): void {
  gridHelper = new THREE.GridHelper(30, 30, 0x444444, 0x222222)
  scene.add(gridHelper)
}

function addAxes(): void {
  axesHelper = new THREE.AxesHelper(10)
  scene.add(axesHelper)
}

function toggleGrid(): void {
  if (sceneSettings.value.showGrid && !gridHelper) {
    addGrid()
  } else if (!sceneSettings.value.showGrid && gridHelper) {
    scene.remove(gridHelper)
    gridHelper = null
  }
}

function toggleAxes(): void {
  if (sceneSettings.value.showAxes && !axesHelper) {
    addAxes()
  } else if (!sceneSettings.value.showAxes && axesHelper) {
    scene.remove(axesHelper)
    axesHelper = null
  }
}

function toggleAutoRotate(): void {
  if (orbitControls) {
    orbitControls.autoRotate = sceneSettings.value.autoRotate
    orbitControls.autoRotateSpeed = 2.0
  }
}

// ==================== 加载 glTF 模型 ====================
async function loadModel(): Promise<void> {
  loadingMessage.value = '正在加载地图模型...'
  loadingStatus.value = '加载中'
  loadingStatusClass.value = 'status-loading'

  // 配置 DRACO 解码器
  const dracoLoader = new DRACOLoader()
  // 使用 CDN 上的 DRACO 解码器库
  dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/')
  dracoLoader.preload()

  const loader = new GLTFLoader()
  loader.setDRACOLoader(dracoLoader)

  try {
    let gltfData: ArrayBuffer | null = null
    let bufferData: ArrayBuffer | null = null

    // 优先使用预加载的模型数据
    const preloaded = await window.api.getPreloadedModel()
    if (preloaded && preloaded.gltfData) {
      console.log('[MapView3D] 使用预加载的模型数据')
      gltfData = preloaded.gltfData
      bufferData = preloaded.binData
    } else {
      // 回退到按需加载
      console.log('[MapView3D] 预加载数据不可用，按需读取模型文件...')
      gltfData = await window.api.readModelFile('models/map/rmuc2026.gltf')

      if (!gltfData) {
        throw new Error('无法读取模型文件，文件可能不存在')
      }
    }

    console.log('[MapView3D] 模型文件读取成功，大小:', gltfData.byteLength, 'bytes')

    // 将 .gltf 转换为文本
    const gltfText = new TextDecoder().decode(gltfData)
    const gltfJson = JSON.parse(gltfText)

    console.log('[MapView3D] glTF JSON 解析成功')

    // 如果 glTF 引用了 .bin 文件且没有预加载，需要读取
    if (!bufferData && gltfJson.buffers && gltfJson.buffers.length > 0) {
      const binUri = gltfJson.buffers[0].uri
      if (binUri && !binUri.startsWith('data:')) {
        console.log('[MapView3D] 读取几何数据文件:', binUri)
        bufferData = await window.api.readModelFile(`models/map/${binUri}`)
        if (!bufferData) {
          throw new Error(`无法读取几何数据文件: ${binUri}`)
        }
        console.log('[MapView3D] 几何数据读取成功，大小:', bufferData.byteLength, 'bytes')
      }
    } else if (bufferData) {
      console.log('[MapView3D] 使用预加载的几何数据，大小:', bufferData.byteLength, 'bytes')
    }

    // 使用 GLTFLoader 的 parse 方法直接解析内存中的数据
    console.log('[MapView3D] 开始解析模型...')

    const gltf = await new Promise<GLTF>((resolve, reject) => {
      // 如果有外部 .bin 文件，需要修改 JSON 使其使用我们提供的 buffer
      if (bufferData && gltfJson.buffers && gltfJson.buffers.length > 0) {
        // 创建 Blob URL 供 GLTFLoader 使用
        const blob = new Blob([bufferData])
        const blobUrl = URL.createObjectURL(blob)
        gltfJson.buffers[0].uri = blobUrl
      }

      const modifiedGltfText = JSON.stringify(gltfJson)

      loader.parse(
        modifiedGltfText,
        '', // 基础路径
        (gltf) => {
          console.log('[MapView3D] 模型解析成功，场景对象:', gltf.scene)
          resolve(gltf)
        },
        (error) => {
          console.error('[MapView3D] 解析错误详情:', error)
          reject(error)
        }
      )
    })

    model = gltf.scene
    if (model) {
      console.log('[MapView3D] 处理模型子对象...')

      // 旋转模型使其水平放置（从竖着转为平放）
      // 大多数 glTF 模型使用 Y-up 坐标系，需要旋转 -90度 使其平放
      model.rotation.x = -Math.PI / 2 // 绕 X 轴旋转 -90度
      console.log('[MapView3D] 模型已旋转为水平方向')

      // 计算模型的边界框，用于对齐到网格
      const box = new THREE.Box3().setFromObject(model)
      const center = box.getCenter(new THREE.Vector3())
      const size = box.getSize(new THREE.Vector3())

      console.log('[MapView3D] 模型边界框:', {
        min: box.min,
        max: box.max,
        center: center,
        size: size
      })

      // 将模型底面对齐到网格平面 (y = 0)
      // box.min.y 是模型底部的 y 坐标，将其移动到 y = 0
      const alignedY = -box.min.y

      // 可选：将模型中心对齐到原点 (x=0, z=0)
      const alignedX = -center.x
      const alignedZ = -center.z

      // 设置初始变换值（用于UI显示和控制）
      modelTransform.value.positionX = alignedX
      modelTransform.value.positionY = alignedY
      modelTransform.value.positionZ = alignedZ

      // 应用初始变换
      updateModelTransform()

      console.log('[MapView3D] 模型位置已调整:', model.position)

      model.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          child.castShadow = true
          child.receiveShadow = true
        }
      })

      scene.add(model)
      console.log('[MapView3D] 模型已添加到场景')
    }

    loadingStatus.value = '已加载'
    loadingStatusClass.value = 'status-success'
    isLoading.value = false

    console.log('[MapView3D] 模型加载流程完成')
  } catch (error) {
    console.error('[MapView3D] 模型加载失败:', error)

    // 提供更详细的错误信息
    let detailedError = '无法加载地图模型文件。'
    if (error instanceof Error) {
      detailedError += ` 错误: ${error.message}`
    }
    detailedError +=
      '\n\n请确保文件 rmuc2026.gltf 和 data.bin 都存在于 resources/models/map/ 目录下。'

    loadingStatus.value = '加载失败'
    loadingStatusClass.value = 'status-error'
    errorMessage.value = detailedError
    isLoading.value = false
  }
}

// ==================== 重试加载 ====================
function retryLoad(): void {
  errorMessage.value = ''
  isLoading.value = true
  loadModel()
}

// ==================== 动画循环 ====================
function animate(): void {
  animationFrameId = requestAnimationFrame(animate)

  // 更新控制器
  if (orbitControls) {
    orbitControls.rotateSpeed = controls.value.rotationSpeed
    orbitControls.zoomSpeed = controls.value.zoomSpeed
    orbitControls.update()
  }

  // 计算 FPS
  frameCount++
  const currentTime = performance.now()
  if (currentTime - lastTime >= 1000) {
    currentFPS.value = frameCount
    frameCount = 0
    lastTime = currentTime
  }

  // 渲染场景
  renderer.render(scene, camera)
}

// ==================== 重置相机 ====================
function resetCamera(): void {
  if (camera && orbitControls) {
    camera.position.set(15, 12, 15)
    camera.lookAt(0, 0, 0)
    orbitControls.target.set(0, 0, 0)
    orbitControls.update()
  }
}

// ==================== 窗口大小调整 ====================
function handleResize(): void {
  if (!canvasContainer.value) return

  const width = canvasContainer.value.clientWidth
  const height = canvasContainer.value.clientHeight

  camera.aspect = width / height
  camera.updateProjectionMatrix()
  renderer.setSize(width, height)
}

// ==================== 模型变换控制 ====================
function updateModelTransform(): void {
  if (!model) return

  // 应用旋转（角度转弧度）
  model.rotation.x = (modelTransform.value.rotationX * Math.PI) / 180
  model.rotation.y = (modelTransform.value.rotationY * Math.PI) / 180
  model.rotation.z = (modelTransform.value.rotationZ * Math.PI) / 180

  // 应用平移
  model.position.x = modelTransform.value.positionX
  model.position.y = modelTransform.value.positionY
  model.position.z = modelTransform.value.positionZ

  // 更新包络框
  if (boundingBoxHelper) {
    boundingBoxHelper.update()
  }

  console.log('[MapView3D] 模型变换已更新:', {
    rotation: modelTransform.value,
    position: model.position
  })
}

function resetModelTransform(): void {
  // 重置为初始值（保留水平放置的旋转）
  modelTransform.value.rotationX = -90
  modelTransform.value.rotationY = 0
  modelTransform.value.rotationZ = 0
  modelTransform.value.positionX = 0
  modelTransform.value.positionY = 0
  modelTransform.value.positionZ = 0

  updateModelTransform()
  console.log('[MapView3D] 模型变换已重置')
}

function toggleBoundingBox(): void {
  if (!model) return

  if (sceneSettings.value.showBoundingBox) {
    // 创建包络框
    if (!boundingBoxHelper) {
      boundingBoxHelper = new THREE.BoxHelper(model, 0x00ff00) // 绿色包络框
      scene.add(boundingBoxHelper)
      console.log('[MapView3D] 包络框已显示')
    }
  } else {
    // 移除包络框
    if (boundingBoxHelper) {
      scene.remove(boundingBoxHelper)
      boundingBoxHelper.dispose()
      boundingBoxHelper = null
      console.log('[MapView3D] 包络框已隐藏')
    }
  }
}

// ==================== 射线扫描功能 ====================

/**
 * 执行射线扫描，识别场地上表面
 */
async function performRayScan(): Promise<void> {
  if (!model || !scene) {
    console.warn('[MapView3D] 模型未加载，无法进行扫描')
    return
  }

  isScanning.value = true
  clearScanResults()

  // 初始化 Raycaster
  raycaster = new THREE.Raycaster()

  // 获取模型边界
  const box = new THREE.Box3().setFromObject(model)
  const minX = box.min.x
  const maxX = box.max.x
  const minZ = box.min.z
  const maxZ = box.max.z

  const density = raycasterSettings.value.rayDensity
  const scanHeight = raycasterSettings.value.scanHeight
  const stepX = (maxX - minX) / density
  const stepZ = (maxZ - minZ) / density

  scanHitPoints = []
  const heightMap: number[][] = []

  console.log(`[MapView3D] 开始射线扫描，密度: ${density}x${density}`)

  // 从上方向下发射射线
  const direction = new THREE.Vector3(0, -1, 0)

  for (let i = 0; i <= density; i++) {
    heightMap[i] = []
    for (let j = 0; j <= density; j++) {
      const x = minX + i * stepX
      const z = minZ + j * stepZ
      const origin = new THREE.Vector3(x, scanHeight, z)

      raycaster.set(origin, direction)
      const intersects = raycaster.intersectObject(model, true)

      if (intersects.length > 0) {
        const hitPoint = intersects[0].point.clone()
        scanHitPoints.push(hitPoint)
        heightMap[i][j] = hitPoint.y
      } else {
        heightMap[i][j] = -Infinity
      }
    }

    // 让出主线程，避免卡顿
    if (i % 10 === 0) {
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  }

  // 计算统计信息
  const validHeights = scanHitPoints.map((p) => p.y)
  if (validHeights.length > 0) {
    scanStats.value.hitCount = scanHitPoints.length
    scanStats.value.minHeight = Math.min(...validHeights)
    scanStats.value.maxHeight = Math.max(...validHeights)
  }

  console.log(`[MapView3D] 扫描完成，击中点数: ${scanHitPoints.length}`)

  // 生成轮廓线
  generateContourLines(heightMap, minX, minZ, stepX, stepZ, density)

  // 更新可视化
  updateSurfaceVisualization()

  isScanning.value = false
}

/**
 * 生成场地轮廓线
 */
function generateContourLines(
  heightMap: number[][],
  minX: number,
  minZ: number,
  stepX: number,
  stepZ: number,
  density: number
): void {
  if (!scene) return

  // 清除旧轮廓线
  if (contourLinesGroup) {
    scene.remove(contourLinesGroup)
    contourLinesGroup = null
  }

  contourLinesGroup = new THREE.Group()
  contourLinesGroup.name = 'contourLines'

  const threshold = raycasterSettings.value.heightThreshold
  const edgePoints: THREE.Vector3[] = []

  // 检测边界点（高度变化超过阈值的位置）
  for (let i = 0; i <= density; i++) {
    for (let j = 0; j <= density; j++) {
      const currentHeight = heightMap[i]?.[j]
      if (currentHeight === undefined || currentHeight === -Infinity) continue

      // 检查相邻点
      const neighbors = [
        heightMap[i - 1]?.[j],
        heightMap[i + 1]?.[j],
        heightMap[i]?.[j - 1],
        heightMap[i]?.[j + 1]
      ]

      let isEdge = false
      for (const neighborHeight of neighbors) {
        if (
          neighborHeight === undefined ||
          neighborHeight === -Infinity ||
          Math.abs(currentHeight - neighborHeight) > threshold
        ) {
          isEdge = true
          break
        }
      }

      if (isEdge) {
        const x = minX + i * stepX
        const z = minZ + j * stepZ
        edgePoints.push(new THREE.Vector3(x, currentHeight + 0.05, z))
      }
    }
  }

  // 创建边界点可视化
  if (edgePoints.length > 0) {
    const geometry = new THREE.BufferGeometry().setFromPoints(edgePoints)
    const material = new THREE.PointsMaterial({
      color: 0x00ff00,
      size: 0.15,
      sizeAttenuation: true
    })
    const points = new THREE.Points(geometry, material)
    contourLinesGroup.add(points)

    // 尝试连接相邻边界点形成轮廓线
    const lineGeometry = new THREE.BufferGeometry()
    const linePositions: number[] = []

    // 简单的最近邻连接
    const usedPoints = new Set<number>()
    let currentIdx = 0
    usedPoints.add(0)
    linePositions.push(edgePoints[0].x, edgePoints[0].y, edgePoints[0].z)

    for (let iter = 0; iter < edgePoints.length - 1; iter++) {
      let nearestDist = Infinity
      let nearestIdx = -1
      const current = edgePoints[currentIdx]

      for (let k = 0; k < edgePoints.length; k++) {
        if (usedPoints.has(k)) continue
        const dist = current.distanceTo(edgePoints[k])
        if (dist < nearestDist && dist < 1.0) {
          // 距离阈值
          nearestDist = dist
          nearestIdx = k
        }
      }

      if (nearestIdx !== -1) {
        usedPoints.add(nearestIdx)
        linePositions.push(
          edgePoints[nearestIdx].x,
          edgePoints[nearestIdx].y,
          edgePoints[nearestIdx].z
        )
        currentIdx = nearestIdx
      }
    }

    if (linePositions.length >= 6) {
      lineGeometry.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3))
      const lineMaterial = new THREE.LineBasicMaterial({ color: 0x00ff00, linewidth: 2 })
      const line = new THREE.Line(lineGeometry, lineMaterial)
      contourLinesGroup.add(line)
    }
  }

  scene.add(contourLinesGroup)
  console.log(`[MapView3D] 生成轮廓点: ${edgePoints.length}`)
}

/**
 * 更新表面可视化
 */
function updateSurfaceVisualization(): void {
  if (!scene) return

  // 更新击中点显示
  if (hitPointsGroup) {
    scene.remove(hitPointsGroup)
    hitPointsGroup = null
  }

  if (raycasterSettings.value.showHitPoints && scanHitPoints.length > 0) {
    hitPointsGroup = new THREE.Group()
    hitPointsGroup.name = 'hitPoints'

    const geometry = new THREE.BufferGeometry().setFromPoints(scanHitPoints)
    const material = new THREE.PointsMaterial({
      color: 0xff6600,
      size: 0.1,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.8
    })
    const points = new THREE.Points(geometry, material)
    hitPointsGroup.add(points)
    scene.add(hitPointsGroup)
  }

  // 更新轮廓线显示
  if (contourLinesGroup) {
    contourLinesGroup.visible = raycasterSettings.value.showContour
  }

  // 更新表面网格显示
  if (surfaceMeshGroup) {
    scene.remove(surfaceMeshGroup)
    surfaceMeshGroup = null
  }

  if (raycasterSettings.value.showSurfaceMesh && scanHitPoints.length > 0) {
    surfaceMeshGroup = new THREE.Group()
    surfaceMeshGroup.name = 'surfaceMesh'

    // 创建简单的表面网格
    const positions: number[] = []
    const colors: number[] = []
    const minY = scanStats.value.minHeight
    const maxY = scanStats.value.maxHeight
    const range = maxY - minY || 1

    for (const point of scanHitPoints) {
      positions.push(point.x, point.y + 0.02, point.z)
      // 根据高度着色
      const t = (point.y - minY) / range
      colors.push(t, 0.5, 1 - t) // 蓝色到红色渐变
    }

    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))

    const material = new THREE.PointsMaterial({
      size: 0.2,
      vertexColors: true,
      transparent: true,
      opacity: 0.6
    })
    const mesh = new THREE.Points(geometry, material)
    surfaceMeshGroup.add(mesh)
    scene.add(surfaceMeshGroup)
  }
}

/**
 * 清除扫描结果
 */
function clearScanResults(): void {
  if (!scene) return

  if (hitPointsGroup) {
    scene.remove(hitPointsGroup)
    hitPointsGroup = null
  }

  if (contourLinesGroup) {
    scene.remove(contourLinesGroup)
    contourLinesGroup = null
  }

  if (surfaceMeshGroup) {
    scene.remove(surfaceMeshGroup)
    surfaceMeshGroup = null
  }

  scanHitPoints = []
  scanStats.value = {
    hitCount: 0,
    minHeight: 0,
    maxHeight: 0
  }

  console.log('[MapView3D] 扫描结果已清除')
}

// ==================== 围墙功能 ====================

/**
 * 创建/更新围墙可视化
 */
function updateBoundaryWalls(): void {
  if (!scene) return

  // 清除旧的围墙
  clearBoundaryWalls()

  if (!boundarySettings.value.enabled) return

  boundaryWallGroup = new THREE.Group()
  boundaryWallGroup.name = 'boundaryWalls'

  const corners = boundarySettings.value.corners
  const height = boundarySettings.value.wallHeight
  const color = new THREE.Color(boundarySettings.value.wallColor)

  // 创建围墙
  for (let i = 0; i < corners.length; i++) {
    const start = corners[i]
    const end = corners[(i + 1) % corners.length]

    // 计算墙壁长度和方向
    const dx = end.x - start.x
    const dz = end.z - start.z
    const length = Math.sqrt(dx * dx + dz * dz)
    const angle = Math.atan2(dz, dx)

    // 创建墙壁几何体
    const wallGeometry = new THREE.BoxGeometry(length, height, 0.1)
    const wallMaterial = new THREE.MeshStandardMaterial({
      color: color,
      transparent: true,
      opacity: boundarySettings.value.wallOpacity,
      side: THREE.DoubleSide,
      emissive: color,
      emissiveIntensity: 0.2
    })

    const wall = new THREE.Mesh(wallGeometry, wallMaterial)

    // 定位墙壁
    wall.position.set((start.x + end.x) / 2, height / 2, (start.z + end.z) / 2)
    wall.rotation.y = -angle

    boundaryWallGroup.add(wall)

    // 添加发光边框线
    const edgesGeometry = new THREE.EdgesGeometry(wallGeometry)
    const edgesMaterial = new THREE.LineBasicMaterial({
      color: color,
      transparent: true,
      opacity: 0.8
    })
    const edges = new THREE.LineSegments(edgesGeometry, edgesMaterial)
    edges.position.copy(wall.position)
    edges.rotation.copy(wall.rotation)
    boundaryWallGroup.add(edges)
  }

  // 创建底部边界线
  const boundaryLinePoints: THREE.Vector3[] = corners.map((c) => new THREE.Vector3(c.x, 0.05, c.z))
  boundaryLinePoints.push(new THREE.Vector3(corners[0].x, 0.05, corners[0].z)) // 闭合

  const lineGeometry = new THREE.BufferGeometry().setFromPoints(boundaryLinePoints)
  const lineMaterial = new THREE.LineBasicMaterial({
    color: color,
    linewidth: 2
  })
  const boundaryLine = new THREE.Line(lineGeometry, lineMaterial)
  boundaryWallGroup.add(boundaryLine)

  scene.add(boundaryWallGroup)

  // 更新角落控制点
  updateCornerHandles()
}

/**
 * 更新角落拖动控制点
 */
function updateCornerHandles(): void {
  if (!scene) return

  // 清除旧的控制点
  if (cornerHandlesGroup) {
    scene.remove(cornerHandlesGroup)
    cornerHandlesGroup = null
  }
  cornerSpheres = []

  if (!boundarySettings.value.enabled || !boundarySettings.value.showCornerHandles) return

  cornerHandlesGroup = new THREE.Group()
  cornerHandlesGroup.name = 'cornerHandles'

  const corners = boundarySettings.value.corners
  const color = new THREE.Color(boundarySettings.value.wallColor)

  for (let i = 0; i < corners.length; i++) {
    // 创建控制点球体
    const sphereGeometry = new THREE.SphereGeometry(0.3, 16, 16)
    const sphereMaterial = new THREE.MeshStandardMaterial({
      color: isEditingBoundary.value && draggedCornerIndex.value === i ? 0xffff00 : color,
      emissive: color,
      emissiveIntensity: 0.5
    })
    const sphere = new THREE.Mesh(sphereGeometry, sphereMaterial)
    sphere.position.set(corners[i].x, 0.3, corners[i].z)
    sphere.userData.cornerIndex = i
    sphere.userData.isCornerHandle = true

    cornerSpheres.push(sphere)
    cornerHandlesGroup.add(sphere)

    // 添加垂直辅助线
    const lineGeometry = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(corners[i].x, 0, corners[i].z),
      new THREE.Vector3(corners[i].x, boundarySettings.value.wallHeight, corners[i].z)
    ])
    const lineMaterial = new THREE.LineDashedMaterial({
      color: color,
      dashSize: 0.2,
      gapSize: 0.1
    })
    const line = new THREE.Line(lineGeometry, lineMaterial)
    line.computeLineDistances()
    cornerHandlesGroup.add(line)

    // 添加坐标标签（使用 Sprite）
    const canvas = document.createElement('canvas')
    canvas.width = 128
    canvas.height = 64
    const ctx = canvas.getContext('2d')
    if (ctx) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.7)'
      ctx.fillRect(0, 0, 128, 64)
      ctx.font = '24px monospace'
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.fillText(`(${corners[i].x.toFixed(1)}, ${corners[i].z.toFixed(1)})`, 64, 40)
    }
    const texture = new THREE.CanvasTexture(canvas)
    const spriteMaterial = new THREE.SpriteMaterial({ map: texture, transparent: true })
    const sprite = new THREE.Sprite(spriteMaterial)
    sprite.position.set(corners[i].x, 1.2, corners[i].z)
    sprite.scale.set(2, 1, 1)
    cornerHandlesGroup.add(sprite)
  }

  scene.add(cornerHandlesGroup)
}

/**
 * 清除围墙
 */
function clearBoundaryWalls(): void {
  if (!scene) return

  if (boundaryWallGroup) {
    boundaryWallGroup.traverse((child) => {
      if ((child as THREE.Mesh).geometry) {
        ;(child as THREE.Mesh).geometry.dispose()
      }
      if ((child as THREE.Mesh).material) {
        const material = (child as THREE.Mesh).material
        if (Array.isArray(material)) {
          material.forEach((m) => m.dispose())
        } else {
          ;(material as THREE.Material).dispose()
        }
      }
    })
    scene.remove(boundaryWallGroup)
    boundaryWallGroup = null
  }

  if (cornerHandlesGroup) {
    cornerHandlesGroup.traverse((child) => {
      if ((child as THREE.Mesh).geometry) {
        ;(child as THREE.Mesh).geometry.dispose()
      }
      if ((child as THREE.Mesh).material) {
        const material = (child as THREE.Mesh).material
        if (Array.isArray(material)) {
          material.forEach((m) => m.dispose())
        } else {
          ;(material as THREE.Material).dispose()
        }
      }
    })
    scene.remove(cornerHandlesGroup)
    cornerHandlesGroup = null
  }
  cornerSpheres = []
}

/**
 * 切换围墙显示
 */
function toggleBoundary(): void {
  updateBoundaryWalls()
  console.log('[MapView3D] 围墙显示:', boundarySettings.value.enabled ? '开启' : '关闭')
}

/**
 * 切换编辑模式
 */
function toggleBoundaryEditMode(): void {
  isEditingBoundary.value = !isEditingBoundary.value

  if (isEditingBoundary.value) {
    // 进入编辑模式：创建地面平面用于拖动检测
    if (!groundPlane) {
      const planeGeometry = new THREE.PlaneGeometry(100, 100)
      const planeMaterial = new THREE.MeshBasicMaterial({
        visible: false,
        side: THREE.DoubleSide
      })
      groundPlane = new THREE.Mesh(planeGeometry, planeMaterial)
      groundPlane.rotation.x = -Math.PI / 2
      groundPlane.position.y = 0
      scene.add(groundPlane)
    }

    // 添加拖动事件监听
    renderer.domElement.addEventListener('mousedown', onBoundaryMouseDown)
    renderer.domElement.addEventListener('mousemove', onBoundaryMouseMove)
    renderer.domElement.addEventListener('mouseup', onBoundaryMouseUp)
    renderer.domElement.style.cursor = 'crosshair'

    console.log('[MapView3D] 进入围墙编辑模式')
  } else {
    // 退出编辑模式
    renderer.domElement.removeEventListener('mousedown', onBoundaryMouseDown)
    renderer.domElement.removeEventListener('mousemove', onBoundaryMouseMove)
    renderer.domElement.removeEventListener('mouseup', onBoundaryMouseUp)
    renderer.domElement.style.cursor = 'default'

    if (groundPlane) {
      scene.remove(groundPlane)
      groundPlane.geometry.dispose()
      ;(groundPlane.material as THREE.Material).dispose()
      groundPlane = null
    }

    isDraggingCorner.value = false
    draggedCornerIndex.value = -1
    updateCornerHandles()

    console.log('[MapView3D] 退出围墙编辑模式')
  }
}

/**
 * 鼠标按下事件处理
 */
function onBoundaryMouseDown(event: MouseEvent): void {
  if (!isEditingBoundary.value || !cornerSpheres.length) return

  const mouse = getMousePosition(event)
  raycaster.setFromCamera(mouse, camera)

  const intersects = raycaster.intersectObjects(cornerSpheres)
  if (intersects.length > 0) {
    const intersectedObject = intersects[0].object as THREE.Mesh
    if (intersectedObject.userData.isCornerHandle) {
      isDraggingCorner.value = true
      draggedCornerIndex.value = intersectedObject.userData.cornerIndex
      orbitControls.enabled = false // 禁用轨道控制
      renderer.domElement.style.cursor = 'grabbing'
    }
  }
}

/**
 * 鼠标移动事件处理
 */
function onBoundaryMouseMove(event: MouseEvent): void {
  if (!isEditingBoundary.value) return

  const mouse = getMousePosition(event)
  raycaster.setFromCamera(mouse, camera)

  if (isDraggingCorner.value && draggedCornerIndex.value >= 0 && groundPlane) {
    // 拖动角落
    const intersects = raycaster.intersectObject(groundPlane)
    if (intersects.length > 0) {
      const point = intersects[0].point
      boundarySettings.value.corners[draggedCornerIndex.value].x = Math.round(point.x * 10) / 10
      boundarySettings.value.corners[draggedCornerIndex.value].z = Math.round(point.z * 10) / 10
      updateBoundaryWalls()
    }
  } else {
    // 悬停检测
    const intersects = raycaster.intersectObjects(cornerSpheres)
    if (intersects.length > 0) {
      renderer.domElement.style.cursor = 'grab'
    } else {
      renderer.domElement.style.cursor = 'crosshair'
    }
  }
}

/**
 * 鼠标释放事件处理
 */
function onBoundaryMouseUp(): void {
  if (isDraggingCorner.value) {
    isDraggingCorner.value = false
    draggedCornerIndex.value = -1
    orbitControls.enabled = true // 恢复轨道控制
    renderer.domElement.style.cursor = 'crosshair'
    updateCornerHandles()
    saveBoundarySettings()
  }
}

/**
 * 获取归一化的鼠标位置
 */
function getMousePosition(event: MouseEvent): THREE.Vector2 {
  const rect = renderer.domElement.getBoundingClientRect()
  return new THREE.Vector2(
    ((event.clientX - rect.left) / rect.width) * 2 - 1,
    -((event.clientY - rect.top) / rect.height) * 2 + 1
  )
}

/**
 * 重置围墙到默认位置
 */
function resetBoundaryCorners(): void {
  boundarySettings.value.corners = [
    { x: -10, z: -6 },
    { x: 10, z: -6 },
    { x: 10, z: 6 },
    { x: -10, z: 6 }
  ]
  updateBoundaryWalls()
  saveBoundarySettings()
  console.log('[MapView3D] 围墙位置已重置')
}

/**
 * 根据模型自动设置围墙
 */
function autoFitBoundary(): void {
  if (!model) {
    console.warn('[MapView3D] 模型未加载，无法自动适配围墙')
    return
  }

  const box = new THREE.Box3().setFromObject(model)
  const padding = 0.5 // 留一点边距

  boundarySettings.value.corners = [
    { x: box.min.x - padding, z: box.min.z - padding },
    { x: box.max.x + padding, z: box.min.z - padding },
    { x: box.max.x + padding, z: box.max.z + padding },
    { x: box.min.x - padding, z: box.max.z + padding }
  ]

  // 同步更新尺寸控制参数
  updateBoundarySizeFromCorners()

  updateBoundaryWalls()
  saveBoundarySettings()
  console.log('[MapView3D] 围墙已自动适配到模型边界')
}

/**
 * 设置边界尺寸预设
 */
function setBoundarySize(preset: 'model' | 'rmuc' | 'custom'): void {
  switch (preset) {
    case 'model':
      // 使用模型包络尺寸
      autoFitBoundary()
      break
    case 'rmuc':
      // RMUC 标准场地尺寸: 28m x 15m
      boundarySize.value.width = 28
      boundarySize.value.length = 15
      boundarySize.value.centerX = 0
      boundarySize.value.centerZ = 0
      boundarySize.value.margin = 0
      applyBoundarySize()
      break
    case 'custom':
      // 保持当前尺寸，打开详细编辑面板
      showCornersDetail.value = true
      break
  }
}

/**
 * 应用边界尺寸到角落坐标
 */
function applyBoundarySize(): void {
  const halfWidth = boundarySize.value.width / 2
  const halfLength = boundarySize.value.length / 2
  const cx = boundarySize.value.centerX
  const cz = boundarySize.value.centerZ

  boundarySettings.value.corners = [
    { x: cx - halfWidth, z: cz - halfLength }, // 左下角
    { x: cx + halfWidth, z: cz - halfLength }, // 右下角
    { x: cx + halfWidth, z: cz + halfLength }, // 右上角
    { x: cx - halfWidth, z: cz + halfLength } // 左上角
  ]

  updateBoundaryWalls()
  saveBoundarySettings()
}

/**
 * 应用边距偏移
 */
function applyBoundaryMargin(): void {
  const margin = boundarySize.value.margin
  const corners = boundarySettings.value.corners

  // 计算当前中心点
  const cx = (corners[0].x + corners[1].x + corners[2].x + corners[3].x) / 4
  const cz = (corners[0].z + corners[1].z + corners[2].z + corners[3].z) / 4

  // 对每个角落应用边距（向外扩展）
  for (let i = 0; i < corners.length; i++) {
    const dx = corners[i].x - cx
    const dz = corners[i].z - cz
    const dist = Math.sqrt(dx * dx + dz * dz)
    if (dist > 0) {
      const factor = (dist + margin) / dist
      corners[i].x = cx + dx * factor
      corners[i].z = cz + dz * factor
    }
  }

  // 更新尺寸显示
  updateBoundarySizeFromCorners()

  updateBoundaryWalls()
  saveBoundarySettings()
}

/**
 * 从角落坐标更新尺寸参数
 */
function updateBoundarySizeFromCorners(): void {
  const corners = boundarySettings.value.corners
  if (corners.length < 4) return

  // 计算边界框
  const minX = Math.min(corners[0].x, corners[1].x, corners[2].x, corners[3].x)
  const maxX = Math.max(corners[0].x, corners[1].x, corners[2].x, corners[3].x)
  const minZ = Math.min(corners[0].z, corners[1].z, corners[2].z, corners[3].z)
  const maxZ = Math.max(corners[0].z, corners[1].z, corners[2].z, corners[3].z)

  boundarySize.value.width = Math.round((maxX - minX) * 10) / 10
  boundarySize.value.length = Math.round((maxZ - minZ) * 10) / 10
  boundarySize.value.centerX = Math.round(((minX + maxX) / 2) * 10) / 10
  boundarySize.value.centerZ = Math.round(((minZ + maxZ) / 2) * 10) / 10
  boundarySize.value.margin = 0
}

/**
 * 角落坐标输入变化处理
 */
function onCornerInputChange(): void {
  updateBoundarySizeFromCorners()
  updateBoundaryWalls()
  saveBoundarySettings()
}

/**
 * 获取角落位置名称
 */
function getCornerPositionName(index: number): string {
  const names = ['左下', '右下', '右上', '左上']
  return names[index] || ''
}

/**
 * 保存围墙设置
 */
async function saveBoundarySettings(): Promise<void> {
  try {
    await window.api.saveSetting('boundaryWallSettings', {
      corners: boundarySettings.value.corners,
      wallHeight: boundarySettings.value.wallHeight,
      wallColor: boundarySettings.value.wallColor,
      wallOpacity: boundarySettings.value.wallOpacity
    })
    console.log('[MapView3D] 围墙设置已保存')
  } catch (error) {
    console.error('[MapView3D] 保存围墙设置失败:', error)
  }
}

/**
 * 加载围墙设置
 */
async function loadBoundarySettings(): Promise<void> {
  try {
    const saved = await window.api.getSetting('boundaryWallSettings')
    if (saved) {
      const settings = saved as {
        corners?: { x: number; z: number }[]
        wallHeight?: number
        wallColor?: string
        wallOpacity?: number
      }
      if (settings.corners) {
        boundarySettings.value.corners = settings.corners
      }
      if (settings.wallHeight !== undefined) {
        boundarySettings.value.wallHeight = settings.wallHeight
      }
      if (settings.wallColor) {
        boundarySettings.value.wallColor = settings.wallColor
      }
      if (settings.wallOpacity !== undefined) {
        boundarySettings.value.wallOpacity = settings.wallOpacity
      }
      console.log('[MapView3D] 围墙设置已加载')
    }
  } catch (error) {
    console.error('[MapView3D] 加载围墙设置失败:', error)
  }
}

// ==================== 返回 Dashboard ====================
function goBack(): void {
  // 这里可以使用路由导航或发射事件
  window.history.back()
}

// ==================== 生命周期 ====================
onMounted(async () => {
  initScene()
  await loadModel()
  await loadBoundarySettings()
  animate()
})

onUnmounted(() => {
  // 清理资源
  if (animationFrameId !== null) {
    cancelAnimationFrame(animationFrameId)
  }

  window.removeEventListener('resize', handleResize)

  if (renderer) {
    renderer.dispose()
  }

  if (orbitControls) {
    orbitControls.dispose()
  }
})
</script>

<style scoped>
.map-view-3d {
  position: relative;
  width: 100vw;
  height: 100vh;
  background: #0a0e1a;
  overflow: hidden;
}

/* 顶部标题栏 */
.view-header {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 60px;
  background: rgba(10, 14, 26, 0.95);
  backdrop-filter: blur(10px);
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 24px;
  z-index: 100;
}

.view-title {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  color: #fff;
  font-family: 'Orbitron', monospace;
}

.view-title svg {
  color: #3b82f6;
}

.back-button {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  background: rgba(59, 130, 246, 0.1);
  border: 1px solid rgba(59, 130, 246, 0.3);
  border-radius: 8px;
  color: #3b82f6;
  font-size: 14px;
  cursor: pointer;
  transition: all 0.2s;
}

.back-button:hover {
  background: rgba(59, 130, 246, 0.2);
  border-color: rgba(59, 130, 246, 0.5);
}

/* Canvas 容器 */
.canvas-container {
  position: absolute;
  top: 60px;
  left: 0;
  right: 0;
  bottom: 0;
  width: 100%;
  height: calc(100vh - 60px);
}

/* HudPanel 内滚动容器 */
.panel-scroll-content {
  height: 100%;
  overflow-y: auto;
  overflow-x: hidden;
  padding-right: 4px;
}

/* 自定义滚动条样式 */
.panel-scroll-content::-webkit-scrollbar {
  width: 6px;
}

.panel-scroll-content::-webkit-scrollbar-track {
  background: rgba(255, 255, 255, 0.05);
  border-radius: 3px;
}

.panel-scroll-content::-webkit-scrollbar-thumb {
  background: rgba(59, 130, 246, 0.4);
  border-radius: 3px;
}

.panel-scroll-content::-webkit-scrollbar-thumb:hover {
  background: rgba(59, 130, 246, 0.6);
}

.control-section {
  margin-bottom: 20px;
  padding-bottom: 16px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
}

.control-section:last-of-type {
  border-bottom: none;
  margin-bottom: 0;
}

.section-title {
  margin: 0 0 12px 0;
  font-size: 14px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.9);
  font-family: 'Orbitron', monospace;
}

.control-item {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
}

.control-item label {
  flex: 1;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.7);
}

.control-item .slider {
  flex: 1;
  height: 4px;
  background: rgba(255, 255, 255, 0.1);
  border-radius: 2px;
  outline: none;
  -webkit-appearance: none;
  appearance: none;
}

.control-item .slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #3b82f6;
  cursor: pointer;
}

.control-item .value {
  min-width: 32px;
  text-align: right;
  font-size: 12px;
  color: #3b82f6;
  font-family: 'Share Tech Mono', monospace;
}

/* 开关样式 */
.toggle-item {
  margin-bottom: 16px;
}

.toggle-label {
  display: flex;
  align-items: center;
  gap: 12px;
  cursor: pointer;
}

.toggle-input {
  display: none;
}

.toggle-switch {
  position: relative;
  width: 44px;
  height: 22px;
  background: rgba(255, 255, 255, 0.1);
  border-radius: 11px;
  transition: background 0.2s;
  flex-shrink: 0;
}

.toggle-switch::after {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  width: 18px;
  height: 18px;
  background: rgba(255, 255, 255, 0.7);
  border-radius: 50%;
  transition: transform 0.2s;
}

.toggle-input:checked + .toggle-switch {
  background: rgba(59, 130, 246, 0.6);
}

.toggle-input:checked + .toggle-switch::after {
  transform: translateX(22px);
  background: #3b82f6;
}

.toggle-text {
  font-size: 13px;
  color: rgba(255, 255, 255, 0.85);
  user-select: none;
}

.checkbox-item {
  gap: 8px;
}

.checkbox-item input[type='checkbox'] {
  width: 16px;
  height: 16px;
  cursor: pointer;
}

.checkbox-item label {
  cursor: pointer;
}

.control-button {
  width: 100%;
  padding: 8px;
  background: rgba(59, 130, 246, 0.1);
  border: 1px solid rgba(59, 130, 246, 0.3);
  border-radius: 6px;
  color: #3b82f6;
  font-size: 13px;
  cursor: pointer;
  transition: all 0.2s;
}

.control-button:hover {
  background: rgba(59, 130, 246, 0.2);
  border-color: rgba(59, 130, 246, 0.5);
}

.control-button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.scan-btn {
  background: rgba(34, 197, 94, 0.1);
  border-color: rgba(34, 197, 94, 0.3);
  color: #22c55e;
  margin-bottom: 8px;
}

.scan-btn:hover:not(:disabled) {
  background: rgba(34, 197, 94, 0.2);
  border-color: rgba(34, 197, 94, 0.5);
}

.clear-btn {
  background: rgba(239, 68, 68, 0.1);
  border-color: rgba(239, 68, 68, 0.3);
  color: #ef4444;
}

.clear-btn:hover {
  background: rgba(239, 68, 68, 0.2);
  border-color: rgba(239, 68, 68, 0.5);
}

/* 扫描统计 */
.scan-stats {
  margin-top: 12px;
  padding: 10px;
  background: rgba(0, 0, 0, 0.2);
  border-radius: 6px;
  font-size: 12px;
}

.stat-item {
  display: flex;
  justify-content: space-between;
  margin-bottom: 4px;
}

.stat-item:last-child {
  margin-bottom: 0;
}

.stat-label {
  color: rgba(255, 255, 255, 0.6);
}

.stat-value {
  color: #22c55e;
  font-family: 'Share Tech Mono', monospace;
}

/* 信息面板 */
.info-panel {
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid rgba(255, 255, 255, 0.05);
}

.info-item {
  display: flex;
  justify-content: space-between;
  margin-bottom: 8px;
  font-size: 12px;
}

.info-label {
  color: rgba(255, 255, 255, 0.6);
}

.info-value {
  color: #fff;
  font-family: 'Share Tech Mono', monospace;
}

.status-pending {
  color: #f59e0b;
}

.status-loading {
  color: #3b82f6;
}

.status-success {
  color: #10b981;
}

.status-error {
  color: #ef4444;
}

/* 加载覆盖层 */
.loading-overlay {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(10, 14, 26, 0.9);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  z-index: 200;
}

.loading-spinner {
  width: 48px;
  height: 48px;
  border: 4px solid rgba(59, 130, 246, 0.2);
  border-top-color: #3b82f6;
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.loading-text {
  margin-top: 20px;
  font-size: 14px;
  color: rgba(255, 255, 255, 0.8);
}

/* 错误覆盖层 */
.error-overlay {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(10, 14, 26, 0.95);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 200;
}

.error-box {
  background: rgba(17, 24, 39, 0.95);
  border: 1px solid rgba(239, 68, 68, 0.3);
  border-radius: 12px;
  padding: 32px;
  max-width: 400px;
  text-align: center;
}

.error-box svg {
  color: #ef4444;
  margin-bottom: 16px;
}

.error-box h3 {
  margin: 0 0 12px 0;
  font-size: 18px;
  color: #fff;
}

.error-box p {
  margin: 0 0 20px 0;
  font-size: 14px;
  color: rgba(255, 255, 255, 0.7);
  line-height: 1.6;
}

.retry-button {
  padding: 10px 24px;
  background: rgba(59, 130, 246, 0.1);
  border: 1px solid rgba(59, 130, 246, 0.3);
  border-radius: 8px;
  color: #3b82f6;
  font-size: 14px;
  cursor: pointer;
  transition: all 0.2s;
}

.retry-button:hover {
  background: rgba(59, 130, 246, 0.2);
  border-color: rgba(59, 130, 246, 0.5);
}

/* 淡入淡出动画 */
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.3s;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

/* 围墙设置样式 */
.boundary-controls {
  margin-top: 8px;
}

.color-picker {
  width: 40px;
  height: 28px;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  background: transparent;
}

.color-picker::-webkit-color-swatch-wrapper {
  padding: 0;
}

.color-picker::-webkit-color-swatch {
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: 4px;
}

.edit-active {
  background: rgba(245, 158, 11, 0.2) !important;
  border-color: rgba(245, 158, 11, 0.5) !important;
  color: #f59e0b !important;
}

.edit-hint {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
  padding: 8px;
  background: rgba(245, 158, 11, 0.1);
  border: 1px solid rgba(245, 158, 11, 0.2);
  border-radius: 6px;
  font-size: 12px;
  color: #f59e0b;
}

.edit-hint svg {
  flex-shrink: 0;
}

.button-group {
  display: flex;
  gap: 8px;
  margin-top: 8px;
}

.button-group .control-button {
  flex: 1;
}

.secondary-btn {
  background: rgba(100, 116, 139, 0.1);
  border-color: rgba(100, 116, 139, 0.3);
  color: #94a3b8;
}

.secondary-btn:hover {
  background: rgba(100, 116, 139, 0.2);
  border-color: rgba(100, 116, 139, 0.5);
}

/* 场地边界尺寸面板 */
.boundary-size-panel,
.corners-detail-panel {
  margin-top: 12px;
  background: rgba(0, 0, 0, 0.2);
  border-radius: 8px;
  overflow: hidden;
}

.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 12px;
  cursor: pointer;
  transition: background 0.2s;
}

.panel-header:hover {
  background: rgba(255, 255, 255, 0.05);
}

.panel-title {
  font-size: 12px;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.8);
}

.expand-icon {
  transition: transform 0.2s;
  color: rgba(255, 255, 255, 0.5);
}

.expand-icon.expanded {
  transform: rotate(180deg);
}

.panel-content {
  padding: 12px;
  border-top: 1px solid rgba(255, 255, 255, 0.05);
}

/* 尺寸预设按钮 */
.size-presets {
  display: flex;
  gap: 6px;
  margin-bottom: 12px;
}

.preset-btn {
  flex: 1;
  padding: 6px 8px;
  background: rgba(59, 130, 246, 0.1);
  border: 1px solid rgba(59, 130, 246, 0.2);
  border-radius: 4px;
  color: #3b82f6;
  font-size: 11px;
  cursor: pointer;
  transition: all 0.2s;
}

.preset-btn:hover {
  background: rgba(59, 130, 246, 0.2);
  border-color: rgba(59, 130, 246, 0.4);
}

/* 尺寸控制 */
.size-controls {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-bottom: 12px;
}

.size-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.size-row label {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.7);
  flex-shrink: 0;
}

.input-group {
  display: flex;
  align-items: center;
  gap: 4px;
}

.number-input {
  width: 70px;
  padding: 4px 8px;
  background: rgba(0, 0, 0, 0.3);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 4px;
  color: #fff;
  font-size: 12px;
  font-family: 'Share Tech Mono', monospace;
  text-align: right;
}

.number-input:focus {
  outline: none;
  border-color: rgba(59, 130, 246, 0.5);
}

.number-input.small {
  width: 55px;
}

.unit {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.5);
  min-width: 16px;
}

/* 边距控制 */
.margin-control {
  display: flex;
  align-items: center;
  gap: 8px;
}

.margin-control label {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.7);
  flex-shrink: 0;
  min-width: 60px;
}

.margin-control .slider {
  flex: 1;
}

.margin-control .value {
  min-width: 45px;
  text-align: right;
  font-size: 12px;
  color: #3b82f6;
  font-family: 'Share Tech Mono', monospace;
}

/* 角落详细编辑 */
.corner-edit-item {
  padding: 10px;
  background: rgba(0, 0, 0, 0.2);
  border-radius: 6px;
  margin-bottom: 8px;
}

.corner-edit-item:last-child {
  margin-bottom: 0;
}

.corner-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.corner-name {
  font-size: 12px;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.9);
}

.corner-pos {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.5);
}

.corner-inputs {
  display: flex;
  gap: 12px;
}

.coord-input {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 1;
}

.coord-input label {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.6);
  font-weight: 500;
}

.corners-list {
  margin-top: 12px;
  padding: 10px;
  background: rgba(0, 0, 0, 0.2);
  border-radius: 6px;
}

.corners-title {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.7);
  margin-bottom: 8px;
  font-weight: 500;
}

.corner-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 4px 0;
  font-size: 12px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
}

.corner-item:last-child {
  border-bottom: none;
}

.corner-label {
  color: rgba(255, 255, 255, 0.6);
}

.corner-coord {
  color: #3b82f6;
  font-family: 'Share Tech Mono', monospace;
}
</style>

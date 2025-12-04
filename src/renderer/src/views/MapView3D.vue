<template>
  <div class="map-view-3d">
    <!-- 返回按钮（浮动在左上角） -->
    <button class="floating-back-button" title="返回Dashboard" @click="goBack">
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
    </button>

    <!-- 3D Canvas容器 -->
    <div
      ref="canvasContainer"
      class="canvas-container"
      tabindex="0"
      @click="onCanvasClick"
      @contextmenu.prevent="onCanvasContextMenu"
    ></div>

    <RobotContextMenu
      v-if="robotContextMenu.visible"
      :visible="robotContextMenu.visible"
      :position="robotContextMenu.position"
      :robot-data="robotContextMenu.data"
      @update="handleRobotUpdate"
      @delete="handleRobotDelete"
      @drive="handleRobotDrive"
      @close="closeRobotContextMenu"
    />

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
      :hide-title-bar="true"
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
          <h3 class="section-title">模拟机器人</h3>
          <div class="control-item toggle-item">
            <label class="toggle-label">
              <input
                v-model="isRobotPlacementMode"
                type="checkbox"
                class="toggle-input"
                @change="toggleRobotPlacementMode"
              />
              <span class="toggle-switch"></span>
              <span class="toggle-text">放置模式</span>
            </label>
          </div>
          <div v-if="isRobotPlacementMode" class="edit-hint">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <circle cx="12" cy="12" r="10"></circle>
              <line x1="12" y1="8" x2="12" y2="16"></line>
              <line x1="8" y1="12" x2="16" y2="12"></line>
            </svg>
            <span>点击地面放置机器人</span>
          </div>
          <div class="info-item">
            <span class="info-label">操作提示:</span>
            <span class="info-value" style="font-size: 11px">左键选择，右键菜单，WASD驾驶</span>
          </div>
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
              max="200"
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
              <span class="toggle-text">显示表面网格 (点云)</span>
            </label>
          </div>
          <div class="control-item toggle-item">
            <label class="toggle-label">
              <input
                v-model="raycasterSettings.showTerrainMesh"
                type="checkbox"
                class="toggle-input"
                @change="updateSurfaceVisualization"
              />
              <span class="toggle-switch"></span>
              <span class="toggle-text">显示地形网格 (实体)</span>
            </label>
          </div>
          <div class="button-group">
            <button class="control-button scan-btn" :disabled="isScanning" @click="performRayScan">
              <span v-if="isScanning">扫描中...</span>
              <span v-else>开始扫描</span>
            </button>
            <button class="control-button clear-btn" @click="clearScanResults">清除结果</button>
          </div>
          <div class="button-group">
            <button
              class="control-button"
              :class="{ 'edit-active': isDeleteMode }"
              @click="toggleDeleteMode"
              :disabled="!savedHeightMap"
            >
              {{ isDeleteMode ? '退出删除模式' : '删除点模式' }}
            </button>
            <button
              class="control-button secondary-btn"
              @click="saveTerrainData"
              :disabled="!savedHeightMap || isSavingTerrain"
            >
              {{ isSavingTerrain ? '保存中...' : '保存地形数据' }}
            </button>
          </div>
          <div v-if="isDeleteMode" class="edit-hint">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
            <span>点击地形上的点将其删除</span>
          </div>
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
                @change="saveBoundarySettings"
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

        <!-- 地图配置管理 -->
        <div class="control-section">
          <h3 class="section-title">地图配置管理</h3>
          <div class="map-config-panel">
            <!-- 当前配置名称 -->
            <div class="current-config">
              <span class="config-label">当前配置:</span>
              <span class="config-name">{{ currentMapConfig || '未保存' }}</span>
            </div>

            <!-- 配置列表 -->
            <div class="config-list-header" @click="showMapConfigList = !showMapConfigList">
              <span>已保存配置 ({{ mapConfigList.length }})</span>
              <svg
                class="expand-icon"
                :class="{ expanded: showMapConfigList }"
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

            <div v-if="showMapConfigList" class="config-list">
              <div
                v-for="config in mapConfigList"
                :key="config.filename"
                class="config-item"
                :class="{ active: currentMapConfig === config.name }"
              >
                <div class="config-info" @click="loadMapConfig(config.filename)">
                  <span class="config-item-name">{{ config.name }}</span>
                  <span class="config-item-date" v-if="config.createdAt">
                    {{ formatConfigDate(config.createdAt) }}
                  </span>
                </div>
                <button
                  class="config-delete-btn"
                  @click.stop="deleteMapConfig(config.filename, config.name)"
                  title="删除配置"
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                  >
                    <polyline points="3 6 5 6 21 6"></polyline>
                    <path
                      d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"
                    ></path>
                  </svg>
                </button>
              </div>
              <div v-if="mapConfigList.length === 0" class="config-empty">暂无保存的配置</div>
            </div>

            <!-- 保存配置 -->
            <div class="save-config-panel">
              <input
                v-model="newConfigName"
                type="text"
                class="config-name-input"
                placeholder="输入配置名称..."
                @keyup.enter="saveMapConfig"
                @click.stop
                @mousedown.stop
              />
              <div class="button-group">
                <button
                  class="control-button save-btn"
                  @click="saveMapConfig"
                  :disabled="!newConfigName.trim() || isSavingConfig"
                >
                  {{ isSavingConfig ? '保存中...' : '保存配置' }}
                </button>
                <button
                  class="control-button secondary-btn"
                  @click="refreshMapConfigList"
                  :disabled="isLoadingConfigs"
                >
                  刷新
                </button>
              </div>
            </div>

            <!-- 加载地形数据 -->
            <div class="terrain-load-section">
              <button
                class="control-button"
                @click="loadSavedTerrainData"
                :disabled="isLoadingTerrain"
              >
                {{ isLoadingTerrain ? '加载中...' : '加载已保存的地形' }}
              </button>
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
              step="1"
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
              step="1"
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
              step="1"
              class="slider"
              @input="updateModelTransform"
            />
            <span class="value">{{ modelTransform.positionZ.toFixed(1) }}</span>
          </div>
          <button class="control-button" @click="resetModelTransform">重置变换</button>
        </div>

        <!-- 物理仿真设置 -->
        <div class="control-section">
          <h3 class="section-title">物理仿真 (Ammo.js)</h3>
          <div class="button-group">
            <button class="control-button" @click="initPhysics" :disabled="physicsSettings.enabled">
              初始化物理世界
            </button>
            <button
              class="control-button secondary-btn"
              @click="stopPhysics"
              :disabled="!physicsSettings.enabled"
            >
              停止
            </button>
          </div>
          <div
            v-if="physicsSettings.enabled"
            class="physics-actions"
            style="margin-top: 10px; display: flex; flex-direction: column; gap: 8px"
          >
            <button class="control-button" @click="generatePhysicsTerrain">
              生成碰撞地形 (基于扫描)
            </button>
            <button class="control-button" @click="spawnPhysicsBall">生成测试球体</button>
            <div class="info-item">
              <span class="info-label">物体数量:</span>
              <span class="info-value">{{ physicsObjectCount }}</span>
            </div>
          </div>
        </div>

        <div class="info-panel">
          <div class="info-item">
            <span class="info-label">加载状态:</span>
            <span class="info-value" :class="loadingStatusClass">{{ loadingStatus }}</span>
          </div>
          <div class="info-item">
            <span class="info-label">FPS:</span>
            <span class="info-value" :class="currentFPS < 30 ? 'warning' : ''">{{ currentFPS }}</span>
          </div>
          <div class="info-item">
            <span class="info-label">Draw Calls:</span>
            <span class="info-value">{{ performanceStats.drawCalls }}</span>
          </div>
          <div class="info-item">
            <span class="info-label">Triangles:</span>
            <span class="info-value">{{ (performanceStats.triangles / 1000).toFixed(1) }}K</span>
          </div>
          <div class="info-item" v-if="performanceStats.memoryMB > 0">
            <span class="info-label">Memory:</span>
            <span class="info-value">{{ performanceStats.memoryMB }}MB</span>
          </div>
          <div class="info-item" v-if="isLowPerformanceMode">
            <span class="info-label" style="color: #f59e0b">⚡ Low Perf Mode</span>
          </div>
        </div>
      </div>
    </HudPanel>

    <!-- 驾驶设置面板 - 使用 HudPanel -->
    <HudPanel
      v-if="drivingRobotId"
      title="🎮 驾驶设置"
      :initial-style="{
        top: '80px',
        right: '340px',
        width: '320px',
        height: '600px',
        minWidth: '300px',
        minHeight: '400px',
        maxWidth: '450px',
        maxHeight: '900px'
      }"
      :resizable="true"
      :hide-title-bar="false"
    >
      <div class="panel-scroll-content">
        <div class="camera-toggle-section">
          <div class="camera-toggle">
            <button
              class="toggle-btn"
              :class="{ active: drivingSettings.cameraMode === 'first' }"
              @click="switchToFirstPerson"
            >
              第一人称
            </button>
            <button
              class="toggle-btn"
              :class="{ active: drivingSettings.cameraMode === 'third' }"
              @click="switchToThirdPerson"
            >
              第三人称
            </button>
          </div>
        </div>

        <!-- 车辆基础参数 -->
        <div class="control-section">
          <h3 class="section-title">车辆参数</h3>
          <div class="control-item">
            <label>车辆质量</label>
            <input
              v-model.number="drivingSettings.vehicleMass"
              type="range"
              min="5"
              max="30"
              step="0.5"
              class="slider"
              tabindex="-1"
            />
            <span class="value">{{ drivingSettings.vehicleMass.toFixed(1) }} kg</span>
          </div>
        </div>

        <!-- 电机参数 -->
        <div class="control-section">
          <h3 class="section-title">发射系统</h3>
          
          <!-- Ammo Type Selector -->
          <div class="control-item" style="display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 8px;">
            <button
              @click="drivingSettings.ammoType = '42mm'"
              :class="['mode-btn', { active: drivingSettings.ammoType === '42mm' }]"
              tabindex="-1"
              style="flex: 1;"
            >
              42mm
            </button>
            <button
              @click="drivingSettings.ammoType = '17mm'"
              :class="['mode-btn', { active: drivingSettings.ammoType === '17mm' }]"
              tabindex="-1"
              style="flex: 1;"
            >
              17mm
            </button>
          </div>

          <div class="control-item">
            <label>发射初速</label>
            <input
              v-model.number="drivingSettings.launchSpeed"
              type="range"
              min="5"
              max="50"
              step="0.5"
              class="slider"
              tabindex="-1"
            />
            <span class="value">{{ drivingSettings.launchSpeed.toFixed(1) }} m/s</span>
          </div>
          <div class="control-item">
            <label>电机功率</label>
            <input
              v-model.number="drivingSettings.motorPower"
              type="range"
              min="40"
              max="200"
              step="10"
              class="slider"
              tabindex="-1"
            />
            <span class="value">{{ drivingSettings.motorPower }} W</span>
          </div>
          <div class="control-item">
            <label>电机扭矩</label>
            <input
              v-model.number="drivingSettings.motorTorque"
              type="range"
              min="0.1"
              max="2.0"
              step="0.1"
              class="slider"
              tabindex="-1"
            />
            <span class="value">{{ drivingSettings.motorTorque.toFixed(1) }} Nm</span>
          </div>
          <div class="control-item">
            <label>功率限制</label>
            <input
              v-model.number="drivingSettings.powerPercent"
              type="range"
              min="10"
              max="100"
              step="5"
              class="slider"
              tabindex="-1"
            />
            <span class="value">{{ drivingSettings.powerPercent }}%</span>
            <div class="info-hint" style="margin-top: 4px; font-size: 10px; color: #60a5fa">
              实际功率:
              {{ ((drivingSettings.motorPower * drivingSettings.powerPercent) / 100).toFixed(0) }}W
            </div>
          </div>
        </div>

        <!-- 悬挂系统参数 -->
        <div class="control-section">
          <h3 class="section-title">悬挂系统</h3>
          <div class="control-item">
            <label>悬挂刚度 <span style="font-size: 10px; opacity: 0.6">(值越大越硬)</span></label>
            <input
              v-model.number="drivingSettings.suspensionStiffness"
              type="range"
              min="5"
              max="50"
              step="1"
              class="slider"
              tabindex="-1"
            />
            <span class="value">{{ drivingSettings.suspensionStiffness.toFixed(1) }}</span>
          </div>
          <div class="control-item">
            <label>悬挂阻尼 <span style="font-size: 10px; opacity: 0.6">(吸收震动)</span></label>
            <input
              v-model.number="drivingSettings.suspensionDamping"
              type="range"
              min="0.5"
              max="5.0"
              step="0.1"
              class="slider"
              tabindex="-1"
            />
            <span class="value">{{ drivingSettings.suspensionDamping.toFixed(1) }}</span>
          </div>
          <div class="control-item">
            <label>压缩阻尼</label>
            <input
              v-model.number="drivingSettings.suspensionCompression"
              type="range"
              min="1.0"
              max="10.0"
              step="0.1"
              class="slider"
              tabindex="-1"
            />
            <span class="value">{{ drivingSettings.suspensionCompression.toFixed(1) }}</span>
          </div>
        </div>

        <!-- 轮胎参数 -->
        <div class="control-section">
          <h3 class="section-title">轮胎参数</h3>
          <div class="control-item">
            <label>轮胎半径</label>
            <input
              v-model.number="drivingSettings.wheelRadius"
              type="range"
              min="0.03"
              max="0.15"
              step="0.01"
              class="slider"
              tabindex="-1"
            />
            <span class="value">{{ (drivingSettings.wheelRadius * 100).toFixed(1) }} cm</span>
          </div>
          <div class="control-item">
            <label>轮胎摩擦 <span style="font-size: 10px; opacity: 0.6">(抓地力)</span></label>
            <input
              v-model.number="drivingSettings.wheelFriction"
              type="range"
              min="100"
              max="2000"
              step="100"
              class="slider"
              tabindex="-1"
              @input="updateFrictionSettings"
            />
            <span class="value">{{ drivingSettings.wheelFriction.toFixed(0) }}</span>
          </div>
          <div class="control-item">
            <label>地面摩擦 <span style="font-size: 10px; opacity: 0.6">(场地)</span></label>
            <input
              v-model.number="drivingSettings.groundFriction"
              type="range"
              min="0.1"
              max="2.0"
              step="0.1"
              class="slider"
              tabindex="-1"
              @input="updateFrictionSettings"
            />
            <span class="value">{{ drivingSettings.groundFriction.toFixed(1) }}</span>
          </div>
          <div class="control-item">
            <label
              >侧翻阻力 <span style="font-size: 10px; opacity: 0.6">(值越小越稳定)</span></label
            >
            <input
              v-model.number="drivingSettings.rollInfluence"
              type="range"
              min="0.0"
              max="1.0"
              step="0.05"
              class="slider"
              tabindex="-1"
            />
            <span class="value">{{ drivingSettings.rollInfluence.toFixed(2) }}</span>
          </div>
        </div>

        <!-- 阻尼参数 -->
        <div class="control-section">
          <h3 class="section-title">运动阻尼</h3>
          <div class="control-item">
            <label>线性阻尼 <span style="font-size: 10px; opacity: 0.6">(影响惯性)</span></label>
            <input
              v-model.number="drivingSettings.linearDamping"
              type="range"
              min="0.0"
              max="1.0"
              step="0.05"
              class="slider"
              tabindex="-1"
            />
            <span class="value">{{ drivingSettings.linearDamping.toFixed(2) }}</span>
          </div>
          <div class="control-item">
            <label>角速度阻尼 <span style="font-size: 10px; opacity: 0.6">(影响旋转)</span></label>
            <input
              v-model.number="drivingSettings.angularDamping"
              type="range"
              min="0.0"
              max="2.0"
              step="0.1"
              class="slider"
              tabindex="-1"
            />
            <span class="value">{{ drivingSettings.angularDamping.toFixed(1) }}</span>
          </div>
        </div>

        <!-- 控制参数 -->
        <div class="control-section">
          <h3 class="section-title">控制参数</h3>
          <div class="control-item">
            <label>转向灵敏度</label>
            <input
              v-model.number="drivingSettings.turnSensitivity"
              type="range"
              min="10"
              max="100"
              step="5"
              class="slider"
              tabindex="-1"
            />
            <span class="value">{{ drivingSettings.turnSensitivity }}%</span>
          </div>
          <div class="control-item">
            <label>云台鼠标阻尼</label>
            <input
              v-model.number="drivingSettings.gimbalMouseDamping"
              type="range"
              min="0.0"
              max="1.0"
              step="0.05"
              class="slider"
              tabindex="-1"
            />
            <span class="value">{{ drivingSettings.gimbalMouseDamping.toFixed(2) }}</span>
          </div>
          <div class="control-item toggle-item">
            <label class="toggle-label">
              <input
                v-model="drivingSettings.showTrajectory"
                type="checkbox"
                class="toggle-input"
                tabindex="-1"
              />
              <span class="toggle-switch"></span>
              <span class="toggle-text">显示弹道线</span>
            </label>
          </div>
        </div>

        <!-- 底盘跟随模式 -->
        <div class="control-section">
          <h3 class="section-title">底盘跟随模式</h3>
          <div class="control-item" style="display: flex; gap: 8px; flex-wrap: wrap">
            <button
              @click="drivingSettings.chassisFollowMode = 'angle'"
              :class="['mode-btn', { active: drivingSettings.chassisFollowMode === 'angle' }]"
              tabindex="-1"
            >
              角度跟随
            </button>
            <button
              @click="drivingSettings.chassisFollowMode = 'speed'"
              :class="['mode-btn', { active: drivingSettings.chassisFollowMode === 'speed' }]"
              tabindex="-1"
            >
              速度跟随
            </button>
            <button
              @click="drivingSettings.chassisFollowMode = 'off'"
              :class="['mode-btn', { active: drivingSettings.chassisFollowMode === 'off' }]"
              tabindex="-1"
            >
              关闭
            </button>
          </div>
          <div class="control-item">
            <label>PID - kP <span style="font-size: 10px; opacity: 0.6">(比例)</span></label>
            <input
              v-model.number="drivingSettings.chassisPID_kP"
              type="range"
              min="0.0"
              max="0.5"
              step="0.01"
              class="slider"
              tabindex="-1"
            />
            <span class="value">{{ drivingSettings.chassisPID_kP.toFixed(2) }}</span>
          </div>
          <div class="control-item">
            <label>PID - kI <span style="font-size: 10px; opacity: 0.6">(积分)</span></label>
            <input
              v-model.number="drivingSettings.chassisPID_kI"
              type="range"
              min="0.0"
              max="0.1"
              step="0.001"
              class="slider"
              tabindex="-1"
            />
            <span class="value">{{ drivingSettings.chassisPID_kI.toFixed(3) }}</span>
          </div>
          <div class="control-item">
            <label>PID - kD <span style="font-size: 10px; opacity: 0.6">(微分)</span></label>
            <input
              v-model.number="drivingSettings.chassisPID_kD"
              type="range"
              min="0.0"
              max="0.1"
              step="0.01"
              class="slider"
              tabindex="-1"
            />
            <span class="value">{{ drivingSettings.chassisPID_kD.toFixed(2) }}</span>
          </div>
        </div>

        <div class="driving-info">
          <div class="key-hints">
            <span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 移动</span>
            <span><kbd>Q</kbd><kbd>E</kbd> 转向</span>
            <span><kbd>ESC</kbd> 退出</span>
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
import { ref, watch, onMounted, onUnmounted, nextTick } from 'vue'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
// 物理引擎 - 使用 Ammo.js (Bullet Physics WASM)
import { AmmoPhysicsWorld } from '../utils/ammo-physics'
import {
  AMMO_42MM,
  AMMO_17MM,
  AMMO_42MM_COLLISION,
  AMMO_17MM_COLLISION
} from '../utils/aerodynamic'
import HudPanel from '../components/HudPanel.vue'
import { RobotManager, RobotData } from '../components/MapView3D/RobotManager'
import RobotContextMenu from '../components/MapView3D/RobotContextMenu.vue'

// ==================== 状态管理 ====================
const canvasContainer = ref<HTMLDivElement | null>(null)
const isLoading = ref(true)
const loadingMessage = ref('正在初始化3D场景...')
const loadingStatus = ref('未加载')
const errorMessage = ref('')

// FPS 计算
let lastTime = performance.now()
let frameCount = 0
const currentFPS = ref(0)

// 机器人管理
let robotManager: RobotManager | null = null
const isRobotPlacementMode = ref(false)
const robotContextMenu = ref({
  visible: false,
  position: { x: 0, y: 0 },
  data: null as RobotData | null
})

// 控制参数
const controls = ref({
  rotationSpeed: 1.0,
  zoomSpeed: 1.0
})

const sceneSettings = ref({
  showGrid: true,
  showAxes: true,
  autoRotate: false,
  showBoundingBox: false,
  shadows: true
})

const modelTransform = ref({
  rotationX: 0, // 初始旋转（度）
  rotationY: 0,
  rotationZ: 0,
  positionX: 0,
  positionY: 0,
  positionZ: 0
})

// 射线扫描设置
const raycasterSettings = ref({
  rayDensity: 60, // 每个方向的射线数量
  scanHeight: 20, // 扫描起始高度
  heightThreshold: 0.5, // 高度变化阈值，用于识别边界
  showHitPoints: false,
  showContour: true,
  showSurfaceMesh: false,
  showTerrainMesh: true
})

const isScanning = ref(false)
const scanStats = ref({
  hitCount: 0,
  minHeight: 0,
  maxHeight: 0
})

const isDeleteMode = ref(false)
const isSavingTerrain = ref(false)

// 物理引擎相关
const physicsSettings = ref({
  engine: 'ammo' as const,
  enabled: false,
  debug: false
})

// Ammo.js 物理世界实例（使用封装类）
let ammoWorld: AmmoPhysicsWorld | null = null
let groundBody: any = null

// 物理对象计数器（用于 UI 显示）
const physicsObjectCount = ref(0)

// 驾驶设置
const drivingSettings = ref({
  // === 车辆基础参数 ===
  vehicleMass: 15.0, // 车辆质量 (kg) - RoboMaster 英雄/步兵约 15-25kg
  launchSpeed: 16.5, // 发射初速 (m/s)
  ammoType: '42mm' as '42mm' | '17mm', // 弹丸类型

  // === 电机参数 ===
  motorPower: 120, // 电机功率 (W) - RoboMaster 标准 80W-120W
  motorTorque: 0.5, // 电机扭矩 (Nm) - 影响加速度
  maxRPM: 6000, // 最大转速 (RPM)
  powerPercent: 50, // 当前功率百分比 (0-100%)

  // === 悬挂系统参数 ===
  suspensionStiffness: 20.0, // 悬挂刚度 (值越大越硬)
  suspensionDamping: 2.3, // 悬挂阻尼 (吸收震动)
  suspensionCompression: 4.4, // 悬挂压缩阻尼
  suspensionRestLength: 0.1, // 悬挂静止长度 (m)
  maxSuspensionTravel: 0.05, // 最大悬挂行程 (m)

  // === 轮胎参数 ===
  wheelRadius: 0.06, // 轮胎半径 (m) - 6cm 麦克纳姆轮
  wheelFriction: 1000.0, // 轮胎摩擦系数 (参考场馆地胶，值越大抓地力越强)
  groundFriction: 1.1, // 地面摩擦系数
  rollInfluence: 0.1, // 侧翻影响因子 (0-1，值越小越稳定)

  // === 阻尼参数 ===
  linearDamping: 0.2, // 线性阻尼 (影响惯性)
  angularDamping: 0.5, // 角速度阻尼 (影响旋转惯性)

  // === 控制参数 ===
  turnSensitivity: 50, // 转向灵敏度 (0-100%)
  cameraMode: 'third' as 'third' | 'first', // 视角模式

  // === 底盘跟随参数 ===
  chassisFollowMode: 'angle' as 'speed' | 'angle' | 'off', // 底盘跟随模式
  chassisPID_kP: 0.08, // PID 比例系数
  chassisPID_kI: 0.0, // PID 积分系数
  chassisPID_kD: 0.02, // PID 微分系数

  // === 云台控制参数 ===
  gimbalMouseDamping: 0.15, // 云台鼠标阻尼 (0-1，值越大越平滑)
  
  // === 辅助功能 ===
  showTrajectory: false // 显示弹道线
})

// 当前正在驾驶的机器人 ID（响应式，用于 UI 显示）
const drivingRobotId = ref<string | null>(null)

// 更新相机模式到 RobotManager
function updateRobotCameraMode(): void {
  if (robotManager) {
    robotManager.setCameraMode(drivingSettings.value.cameraMode)
  }
}

// 监听底盘跟随参数变化
watch(
  () => [
    drivingSettings.value.chassisFollowMode,
    drivingSettings.value.chassisPID_kP,
    drivingSettings.value.chassisPID_kI,
    drivingSettings.value.chassisPID_kD,
    drivingSettings.value.gimbalMouseDamping,
    drivingSettings.value.showTrajectory,
    drivingSettings.value.launchSpeed,
    drivingSettings.value.ammoType
  ],
  () => {
    if (robotManager) {
      robotManager.setChassisFollowParams({
        mode: drivingSettings.value.chassisFollowMode,
        kP: drivingSettings.value.chassisPID_kP,
        kI: drivingSettings.value.chassisPID_kI,
        kD: drivingSettings.value.chassisPID_kD
      })
      robotManager.setGimbalMouseDamping(drivingSettings.value.gimbalMouseDamping)
      robotManager.setShowTrajectory(drivingSettings.value.showTrajectory)
      robotManager.setLaunchSpeed(drivingSettings.value.launchSpeed)
      robotManager.setAmmoType(drivingSettings.value.ammoType)
    }
  }
)

// 切换到第一人称视角
function switchToFirstPerson(): void {
  drivingSettings.value.cameraMode = 'first'
  updateRobotCameraMode()
}

// 切换到第三人称视角
function switchToThirdPerson(): void {
  drivingSettings.value.cameraMode = 'third'
  updateRobotCameraMode()
}

// 保存的扫描数据用于生成地形
let savedHeightMap: {
  data: number[][]
  minX: number
  minZ: number
  stepX: number
  stepZ: number
  density: number
} | null = null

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

// 地图配置管理
const mapConfigList = ref<Array<{ name: string; filename: string; createdAt?: string }>>([])
const currentMapConfig = ref<string | null>(null)
const newConfigName = ref('')
const showMapConfigList = ref(false)
const isSavingConfig = ref(false)
const isLoadingConfigs = ref(false)
const isLoadingTerrain = ref(false)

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
let terrainMeshGroup: THREE.Group | null = null
let scanHitPoints: THREE.Vector3[] = []

// 删除模式高亮指示器
let deleteHighlightMesh: THREE.Mesh | null = null

// 围墙相关对象
let boundaryWallGroup: THREE.Group | null = null
let cornerHandlesGroup: THREE.Group | null = null
let cornerSpheres: THREE.Mesh[] = []
let groundPlane: THREE.Mesh | null = null
// 物理围墙刚体列表
let boundaryPhysicsBodies: any[] = []

// 性能监控和优化
const performanceStats = ref({
  drawCalls: 0,
  triangles: 0,
  memoryMB: 0
})
const isLowPerformanceMode = ref(false)
let lastFrameTime = performance.now()
let frameTimeHistory: number[] = []
const frameTimeHistorySize = 120 // 保留最近120帧的历史记录
const minFPS = 30 // 最低帧率阈值

// ==================== 初始化 Three.js 场景 ====================
function initScene(): void {
  console.log('[MapView3D] initScene() 开始执行')

  if (!canvasContainer.value) {
    console.error('[MapView3D] canvasContainer.value 为 null，无法初始化场景')
    return
  }

  try {
    // 1. 创建核心对象（最快速度）
    scene = new THREE.Scene()
    scene.background = new THREE.Color(0x0a0e1a)
    
    // 获取尺寸
    const width = canvasContainer.value.clientWidth
    const height = canvasContainer.value.clientHeight

    // 2. 创建相机（必需）
    camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 1000)
    camera.position.set(15, 12, 15)
    camera.lookAt(0, 0, 0)

    // 3. 创建渲染器（优化设置）
    renderer = new THREE.WebGLRenderer({ 
      antialias: true,
      alpha: false, // 不需要透明度，提升性能
      powerPreference: 'high-performance', // 使用高性能GPU
      stencil: false // 禁用模板缓冲，提升性能
    })
    renderer.setSize(width, height)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)) // 限制最大像素比
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.0
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.info.autoReset = true
    canvasContainer.value.appendChild(renderer.domElement)

    // 4. 创建轨道控制器
    orbitControls = new OrbitControls(camera, renderer.domElement)
    orbitControls.enableDamping = true
    orbitControls.dampingFactor = 0.05
    orbitControls.minDistance = 5
    orbitControls.maxDistance = 50
    orbitControls.maxPolarAngle = Math.PI / 2

    // 5. 添加基础光源（快速版本）
    addLightsOptimized()

    // 6. 创建地面平面（用于射线检测）
    const planeGeometry = new THREE.PlaneGeometry(100, 100)
    planeGeometry.computeBoundingSphere() // 预计算边界球
    const planeMaterial = new THREE.MeshBasicMaterial({
      visible: false,
      side: THREE.DoubleSide
    })
    groundPlane = new THREE.Mesh(planeGeometry, planeMaterial)
    groundPlane.rotation.x = -Math.PI / 2
    groundPlane.position.y = 0
    groundPlane.matrixAutoUpdate = false // 静态对象，禁用自动矩阵更新
    groundPlane.updateMatrix()
    scene.add(groundPlane)

    // 7. 初始化 Raycaster
    raycaster = new THREE.Raycaster()

    // 8. 初始化机器人管理器
    robotManager = new RobotManager(scene, camera, orbitControls)
    robotManager.setDrivingStateCallback((robotId) => {
      drivingRobotId.value = robotId
    })

    // 9. 监听窗口大小变化
    window.addEventListener('resize', handleResize)

    console.log('[MapView3D] 核心场景初始化完成')

    // 10. 延迟加载非关键元素（不阻塞场景显示）
    setTimeout(() => {
      // 添加雾效
      scene.fog = new THREE.Fog(0x0a0e1a, 50, 200)
      
      // 添加辅助对象
      if (sceneSettings.value.showGrid) {
        addGrid()
      }
      if (sceneSettings.value.showAxes) {
        addAxes()
      }
      
      console.log('[MapView3D] 辅助元素加载完成')
    }, 100)

    console.log('[MapView3D] initScene() 执行完成')
  } catch (error) {
    console.error('[MapView3D] initScene() 执行失败:', error)
    throw error
  }
}

// ==================== 添加光源（优化版本）====================
function addLightsOptimized(): void {
  // 环境光（提供基础照明）
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.7) // 稍微提高强度，减少对其他光源依赖
  scene.add(ambientLight)

  // 主光源（模拟太阳光）
  const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8)
  directionalLight.position.set(10, 20, 10)
  directionalLight.castShadow = true
  
  // 优化阴影设置
  directionalLight.shadow.camera.left = -20
  directionalLight.shadow.camera.right = 20
  directionalLight.shadow.camera.top = 20
  directionalLight.shadow.camera.bottom = -20
  directionalLight.shadow.mapSize.width = 2048
  directionalLight.shadow.mapSize.height = 2048
  directionalLight.shadow.bias = -0.0001
  directionalLight.shadow.normalBias = 0.02
  // 自动更新阴影矩阵
  directionalLight.shadow.camera.updateProjectionMatrix()
  scene.add(directionalLight)

  // 补光（简化，只添加一个）
  const fillLight = new THREE.DirectionalLight(0x6090ff, 0.3)
  fillLight.position.set(-10, 8, -10)
  scene.add(fillLight)

  // 延迟添加点光源（氛围光，非必需）
  setTimeout(() => {
    const pointLight1 = new THREE.PointLight(0xff4040, 0.4, 30)
    pointLight1.position.set(-8, 2, -8)
    scene.add(pointLight1)

    const pointLight2 = new THREE.PointLight(0x4040ff, 0.4, 30)
    pointLight2.position.set(8, 2, 8)
    scene.add(pointLight2)
  }, 200)
}

// ==================== 添加辅助对象（优化）====================
function addGrid(): void {
  if (!gridHelper) {
    // 使用较少的分割数以提升性能
    gridHelper = new THREE.GridHelper(30, 30, 0x444444, 0x222222)
    gridHelper.material.transparent = true
    gridHelper.material.opacity = 0.5
    gridHelper.matrixAutoUpdate = false // 静态对象，禁用自动更新
    gridHelper.updateMatrix()
    scene.add(gridHelper)
  }
}

function addAxes(): void {
  if (!axesHelper) {
    axesHelper = new THREE.AxesHelper(10)
    axesHelper.matrixAutoUpdate = false // 静态对象
    axesHelper.updateMatrix()
    scene.add(axesHelper)
  }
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

  // 配置 DRACO 解码器（优化配置）
  const dracoLoader = new DRACOLoader()
  dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/')
  dracoLoader.setDecoderConfig({ 
    type: 'js' // 使用 JS 解码器，比 WASM 启动快
  })
  // 预加载解码器
  dracoLoader.preload()

  const loader = new GLTFLoader()
  loader.setDRACOLoader(dracoLoader)

  try {
    let gltfData: ArrayBuffer | null = null

    // 优先使用预加载的模型数据
    const preloaded = await window.api.getPreloadedModel()
    if (preloaded && preloaded.gltfData) {
      console.log('[MapView3D] 使用预加载的 GLB 模型数据')
      gltfData = preloaded.gltfData
    } else {
      // 回退到按需加载
      console.log('[MapView3D] 预加载数据不可用，按需读取模型文件...')
      loadingMessage.value = '正在读取模型文件...'
      gltfData = await window.api.readModelFile('models/map/rmuc2026.glb')

      if (!gltfData) {
        throw new Error('无法读取模型文件，文件可能不存在')
      }
    }

    console.log('[MapView3D] GLB 文件读取成功，大小:', gltfData.byteLength, 'bytes')

    // 解析 GLB 模型（二进制格式，直接解析）
    loadingMessage.value = '正在解析模型数据...'
    console.log('[MapView3D] 开始解析 GLB 模型...')

    const gltf = await new Promise<GLTF>((resolve, reject) => {
      loader.parse(
        gltfData,
        '',
        (gltf) => {
          console.log('[MapView3D] GLB 模型解析成功')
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
      loadingMessage.value = '正在优化模型...'

      // 新模型已经是正确朝向，无需旋转
      
      // 快速边界框计算（不遍历所有子对象，只用根对象）
      const box = new THREE.Box3()
      box.setFromObject(model)
      const center = box.getCenter(new THREE.Vector3())

      // 将模型底面对齐到网格平面并居中
      const alignedY = -box.min.y
      const alignedX = -center.x
      const alignedZ = -center.z

      // 直接设置位置，不调用 updateModelTransform()（减少一次渲染）
      model.position.set(alignedX, alignedY, alignedZ)
      modelTransform.value.positionX = alignedX
      modelTransform.value.positionY = alignedY
      modelTransform.value.positionZ = alignedZ

      console.log('[MapView3D] 模型位置已调整:', model.position)

      // 立即添加到场景（关键：尽快显示）
      scene.add(model)
      console.log('[MapView3D] 模型已添加到场景')
      
      // 立即结束加载状态（让用户能看到模型）
      loadingStatus.value = '已加载'
      loadingStatusClass.value = 'status-success'
      isLoading.value = false

      // 后台异步优化：几何体合并、材质优化
      setTimeout(() => {
        console.log('[MapView3D] 开始后台优化...')
        
        // 收集所有需要处理的mesh
        const meshes: THREE.Mesh[] = []
        if (model) {
          model.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              const mesh = child as THREE.Mesh
              meshes.push(mesh)
              
              // 优化材质：禁用不必要的特性
              if (mesh.material) {
                const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
                materials.forEach((mat: THREE.Material) => {
                  if (mat instanceof THREE.MeshStandardMaterial) {
                    // 降低材质复杂度
                    mat.flatShading = false
                    mat.needsUpdate = true
                  }
                })
              }
            }
          })
        }

        console.log(`[MapView3D] 找到 ${meshes.length} 个网格对象`)

        // 分批设置阴影（每批20个，提高效率）
        const batchSize = 20
        let processedCount = 0
        
        const processBatch = (startIndex: number) => {
          const endIndex = Math.min(startIndex + batchSize, meshes.length)
          
          for (let i = startIndex; i < endIndex; i++) {
            meshes[i].castShadow = true
            meshes[i].receiveShadow = true
            processedCount++
          }

          if (endIndex < meshes.length) {
            // 使用 requestIdleCallback 在浏览器空闲时处理
            if ('requestIdleCallback' in window) {
              requestIdleCallback(() => processBatch(endIndex))
            } else {
              requestAnimationFrame(() => processBatch(endIndex))
            }
          } else {
            console.log(`[MapView3D] 阴影优化完成，处理了 ${processedCount} 个网格`)
          }
        }

        processBatch(0)
      }, 100) // 延迟100ms，确保第一帧渲染完成
    }

    console.log('[MapView3D] 模型加载流程完成')
  } catch (error) {
    console.error('[MapView3D] 模型加载失败:', error)

    // 提供更详细的错误信息
    let detailedError = '无法加载地图模型文件。'
    if (error instanceof Error) {
      detailedError += ` 错误: ${error.message}`
    }
    detailedError +=
      '\n\n请确保文件 rmuc2026.glb 存在于 resources/models/map/ 目录下。'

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

  // 性能监控：计算帧时间
  const currentTime = performance.now()
  const deltaTime = currentTime - lastFrameTime
  lastFrameTime = currentTime

  // 记录帧时间历史
  frameTimeHistory.push(deltaTime)
  if (frameTimeHistory.length > frameTimeHistorySize) {
    frameTimeHistory.shift()
  }

  // 自适应性能调整（每60帧检查一次）
  if (frameCount % 60 === 0) {
    adaptPerformance()
  }

  // 更新控制器（降低更新频率以节省性能）
  if (orbitControls && frameCount % 1 === 0) {
    orbitControls.rotateSpeed = controls.value.rotationSpeed
    orbitControls.zoomSpeed = controls.value.zoomSpeed
    orbitControls.update()
  }

  // 更新物理引擎（固定时间步长）
  if (physicsSettings.value.enabled) {
    updatePhysics()
  }

  // 更新机器人管理器
  if (robotManager) {
    robotManager.update()
  }

  // 计算 FPS
  frameCount++
  if (currentTime - lastTime >= 1000) {
    currentFPS.value = frameCount
    updatePerformanceStats()
    frameCount = 0
    lastTime = currentTime
  }

  // 渲染场景（无帧率限制，全速渲染）
  if (renderer && scene && camera) {
    renderer.render(scene, camera)
  }
}

// ==================== 性能优化函数 ====================

/**
 * 自适应性能调整
 */
function adaptPerformance(): void {
  if (frameTimeHistory.length < 30) return

  // 计算平均帧时间
  const avgFrameTime = frameTimeHistory.reduce((a, b) => a + b, 0) / frameTimeHistory.length
  const avgFPS = 1000 / avgFrameTime

  // 如果帧率低于30，启用低性能模式
  if (avgFPS < minFPS && !isLowPerformanceMode.value) {
    console.warn(`[性能优化] 帧率过低 (${avgFPS.toFixed(1)} FPS)，启用低性能模式`)
    isLowPerformanceMode.value = true
    applyLowPerformanceSettings()
  } else if (avgFPS > 45 && isLowPerformanceMode.value) {
    console.log(`[性能优化] 帧率恢复 (${avgFPS.toFixed(1)} FPS)，关闭低性能模式`)
    isLowPerformanceMode.value = false
    applyNormalPerformanceSettings()
  }
}

/**
 * 应用低性能设置
 */
function applyLowPerformanceSettings(): void {
  if (!renderer) return

  // 降低阴影质量
  renderer.shadowMap.enabled = false
  
  // 降低抗锯齿
  renderer.setPixelRatio(1)
  
  // 简化材质
  scene.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      const material = object.material as THREE.Material
      if (material) {
        material.needsUpdate = true
      }
    }
  })

  console.log('[性能优化] 已应用低性能设置')
}

/**
 * 应用正常性能设置
 */
function applyNormalPerformanceSettings(): void {
  if (!renderer) return

  // 恢复阴影
  renderer.shadowMap.enabled = sceneSettings.value.shadows
  
  // 恢复抗锯齿
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))

  console.log('[性能优化] 已恢复正常性能设置')
}

/**
 * 更新性能统计信息
 */
function updatePerformanceStats(): void {
  if (!renderer) return

  const info = renderer.info
  performanceStats.value = {
    drawCalls: info.render.calls,
    triangles: info.render.triangles,
    memoryMB: (performance as any).memory?.usedJSHeapSize 
      ? Math.round((performance as any).memory.usedJSHeapSize / 1024 / 1024)
      : 0
  }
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

  // 获取扫描范围
  let minX, maxX, minZ, maxZ

  if (boundarySettings.value.enabled && boundarySettings.value.corners.length >= 3) {
    // 使用围墙边界
    const xs = boundarySettings.value.corners.map((c) => c.x)
    const zs = boundarySettings.value.corners.map((c) => c.z)
    minX = Math.min(...xs)
    maxX = Math.max(...xs)
    minZ = Math.min(...zs)
    maxZ = Math.max(...zs)
    console.log(
      `[MapView3D] 使用围墙边界进行扫描: [${minX.toFixed(2)}, ${maxX.toFixed(2)}] x [${minZ.toFixed(2)}, ${maxZ.toFixed(2)}]`
    )
  } else {
    // 使用模型边界
    const box = new THREE.Box3().setFromObject(model)
    minX = box.min.x
    maxX = box.max.x
    minZ = box.min.z
    maxZ = box.max.z
  }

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

  // 保存高度图数据供物理引擎使用
  savedHeightMap = {
    data: heightMap,
    minX,
    minZ,
    stepX,
    stepZ,
    density
  }
  console.log('[MapView3D] 高度图数据已保存，可用于生成物理地形')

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

  // 更新表面网格显示 (点云)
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

  // 更新地形网格显示 (实体)
  if (terrainMeshGroup) {
    scene.remove(terrainMeshGroup)
    terrainMeshGroup = null
  }

  if (raycasterSettings.value.showTerrainMesh && savedHeightMap) {
    terrainMeshGroup = new THREE.Group()
    terrainMeshGroup.name = 'terrainMesh'

    const { data, minX, minZ, stepX, stepZ, density } = savedHeightMap
    const vertices: number[] = []
    const indices: number[] = []
    const colors: number[] = []
    const uvs: number[] = []

    const minY = scanStats.value.minHeight
    const maxY = scanStats.value.maxHeight
    const range = maxY - minY || 1

    // 构建顶点
    for (let i = 0; i <= density; i++) {
      for (let j = 0; j <= density; j++) {
        let h = data[i][j]
        if (h === -Infinity) h = minY // 使用最低点填充无效值

        const x = minX + i * stepX
        const z = minZ + j * stepZ
        vertices.push(x, h, z)

        // UV
        uvs.push(i / density, j / density)

        // Color
        const t = (h - minY) / range
        colors.push(t, 0.5, 1 - t)
      }
    }

    // 构建索引
    const width = density + 1
    for (let i = 0; i < density; i++) {
      for (let j = 0; j < density; j++) {
        const p1 = i * width + j
        const p2 = i * width + (j + 1)
        const p3 = (i + 1) * width + j
        const p4 = (i + 1) * width + (j + 1)

        // Triangle 1: p1-p3-p2
        indices.push(p1, p3, p2)
        // Triangle 2: p2-p3-p4
        indices.push(p2, p3, p4)
      }
    }

    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()

    const material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      wireframe: false,
      roughness: 0.8,
      metalness: 0.2,
      polygonOffset: true,
      polygonOffsetFactor: 1, // 避免与原始模型z-fighting
      polygonOffsetUnits: 1
    })

    const mesh = new THREE.Mesh(geometry, material)
    terrainMeshGroup.add(mesh)

    // 添加线框叠加
    const wireframeMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      wireframe: true,
      transparent: true,
      opacity: 0.1
    })
    const wireframe = new THREE.Mesh(geometry, wireframeMaterial)
    terrainMeshGroup.add(wireframe)

    scene.add(terrainMeshGroup)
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

  if (terrainMeshGroup) {
    scene.remove(terrainMeshGroup)
    terrainMeshGroup = null
  }

  scanHitPoints = []
  savedHeightMap = null
  scanStats.value = {
    hitCount: 0,
    minHeight: 0,
    maxHeight: 0
  }

  // 退出删除模式
  if (isDeleteMode.value) {
    toggleDeleteMode()
  }

  console.log('[MapView3D] 扫描结果已清除')
}

/**
 * 切换删除模式
 */
function toggleDeleteMode(): void {
  if (!savedHeightMap) return

  isDeleteMode.value = !isDeleteMode.value

  if (isDeleteMode.value) {
    renderer.domElement.addEventListener('mousemove', onDeleteModeMouseMove)
    renderer.domElement.style.cursor = 'crosshair'
    // 创建高亮指示器
    createDeleteHighlight()
  } else {
    renderer.domElement.removeEventListener('mousemove', onDeleteModeMouseMove)
    renderer.domElement.style.cursor = 'default'
    // 移除高亮指示器
    removeDeleteHighlight()
  }
}

/**
 * 创建删除模式高亮指示器
 */
function createDeleteHighlight(): void {
  if (deleteHighlightMesh) return

  const geometry = new THREE.SphereGeometry(0.15, 16, 16)
  const material = new THREE.MeshBasicMaterial({
    color: 0xff4444,
    transparent: true,
    opacity: 0.8
  })
  deleteHighlightMesh = new THREE.Mesh(geometry, material)
  deleteHighlightMesh.visible = false
  scene.add(deleteHighlightMesh)
}

/**
 * 移除删除模式高亮指示器
 */
function removeDeleteHighlight(): void {
  if (deleteHighlightMesh) {
    scene.remove(deleteHighlightMesh)
    deleteHighlightMesh.geometry.dispose()
    ;(deleteHighlightMesh.material as THREE.Material).dispose()
    deleteHighlightMesh = null
  }
}

/**
 * 删除模式下鼠标移动事件
 */
function onDeleteModeMouseMove(event: MouseEvent): void {
  if (!isDeleteMode.value || !savedHeightMap || !deleteHighlightMesh) return

  const mouse = getMousePosition(event)
  raycaster.setFromCamera(mouse, camera)

  // 检测与地形网格或点云的碰撞
  const objectsToTest: THREE.Object3D[] = []
  if (terrainMeshGroup) objectsToTest.push(terrainMeshGroup)
  if (surfaceMeshGroup) objectsToTest.push(surfaceMeshGroup)
  if (hitPointsGroup) objectsToTest.push(hitPointsGroup)

  if (objectsToTest.length === 0) {
    deleteHighlightMesh.visible = false
    return
  }

  const intersects = raycaster.intersectObjects(objectsToTest, true)

  if (intersects.length > 0) {
    const hitPoint = intersects[0].point
    const { minX, minZ, stepX, stepZ, data } = savedHeightMap

    // 计算网格索引
    const i = Math.round((hitPoint.x - minX) / stepX)
    const j = Math.round((hitPoint.z - minZ) / stepZ)

    // 检查索引是否有效且该点未被删除
    if (i >= 0 && i < data.length && j >= 0 && j < data[0].length && data[i][j] !== -Infinity) {
      // 计算该点的实际位置
      const x = minX + i * stepX
      const z = minZ + j * stepZ
      const y = data[i][j]

      deleteHighlightMesh.position.set(x, y + 0.1, z)
      deleteHighlightMesh.visible = true
    } else {
      deleteHighlightMesh.visible = false
    }
  } else {
    deleteHighlightMesh.visible = false
  }
}

/**
 * 从 savedHeightMap 重建 scanHitPoints
 */
function rebuildScanHitPoints(): void {
  if (!savedHeightMap) return

  scanHitPoints = []
  const { data, minX, minZ, stepX, stepZ } = savedHeightMap
  const validHeights: number[] = []

  for (let i = 0; i < data.length; i++) {
    for (let j = 0; j < data[i].length; j++) {
      const h = data[i][j]
      if (h !== -Infinity) {
        const x = minX + i * stepX
        const z = minZ + j * stepZ
        scanHitPoints.push(new THREE.Vector3(x, h, z))
        validHeights.push(h)
      }
    }
  }

  // 更新统计
  if (validHeights.length > 0) {
    scanStats.value.hitCount = scanHitPoints.length
    scanStats.value.minHeight = Math.min(...validHeights)
    scanStats.value.maxHeight = Math.max(...validHeights)
  } else {
    scanStats.value.hitCount = 0
  }
}

/**
 * 保存地形数据
 */
async function saveTerrainData(): Promise<void> {
  if (!savedHeightMap) return

  isSavingTerrain.value = true
  try {
    // 去除 Proxy
    const dataToSave = JSON.parse(JSON.stringify(savedHeightMap))
    const result = await window.api.saveTerrainData(dataToSave)

    if (result.success) {
      alert('地形数据保存成功！')
    } else {
      alert('保存失败: ' + result.error)
    }
  } catch (error) {
    console.error('保存地形数据出错:', error)
    alert('保存出错')
  } finally {
    isSavingTerrain.value = false
  }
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
 * 更新摩擦力设置
 */
function updateFrictionSettings(): void {
  if (!ammoWorld) return

  // 更新地面摩擦力
  if (groundBody) {
    ammoWorld.setBodyFriction(groundBody, drivingSettings.value.groundFriction)
  }

  // 更新所有车辆的车轮摩擦力
  const robotId = robotManager?.getDrivingRobotId()
  if (robotId) {
    ammoWorld.setVehicleWheelFriction(robotId, drivingSettings.value.wheelFriction)
  }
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
    // 进入编辑模式
    // groundPlane 已在 initScene 中创建，无需重复创建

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

    // groundPlane 保持存在，用于机器人放置等功能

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
    // 使用 JSON.parse(JSON.stringify()) 去除 Vue 的 Proxy 包装，防止 IPC 克隆错误
    const settingsToSave = JSON.parse(
      JSON.stringify({
        corners: boundarySettings.value.corners,
        wallHeight: boundarySettings.value.wallHeight,
        wallColor: boundarySettings.value.wallColor,
        wallOpacity: boundarySettings.value.wallOpacity
      })
    )

    await window.api.saveSetting('boundaryWallSettings', settingsToSave)
    console.log('[MapView3D] 围墙设置已保存')

    // 更新物理围墙
    updateBoundaryPhysics()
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

// ==================== 地图配置管理 ====================

/**
 * 刷新地图配置列表
 */
async function refreshMapConfigList(): Promise<void> {
  isLoadingConfigs.value = true
  try {
    const result = await window.api.mapConfig.list()
    if (result.success) {
      mapConfigList.value = result.configs
      console.log('[MapView3D] 地图配置列表已刷新:', result.configs.length, '个')
    } else {
      console.error('[MapView3D] 获取配置列表失败:', result.error)
    }
  } catch (error) {
    console.error('[MapView3D] 刷新配置列表出错:', error)
  } finally {
    isLoadingConfigs.value = false
  }
}

/**
 * 保存当前地图配置
 */
async function saveMapConfig(): Promise<void> {
  const name = newConfigName.value.trim()
  if (!name) {
    alert('请输入配置名称')
    return
  }

  // 检查是否已生成物理地形数据
  if (!savedHeightMap) {
    const confirmSave = confirm(
      '警告：物理地形数据尚未生成。\n\n如果现在保存，配置将不包含物理地形网格，加载时可能无法进行物理碰撞检测。\n\n是否仍要继续保存？'
    )
    if (!confirmSave) {
      return
    }
  }

  isSavingConfig.value = true
  try {
    // 计算边界中心偏移量（用于自动对齐到世界原点）
    let offsetX = 0
    let offsetZ = 0
    
    if (boundarySettings.value.corners.length > 0) {
      const corners = boundarySettings.value.corners
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity
      
      corners.forEach(c => {
        minX = Math.min(minX, c.x)
        maxX = Math.max(maxX, c.x)
        minZ = Math.min(minZ, c.z)
        maxZ = Math.max(maxZ, c.z)
      })
      
      // 计算中心点
      const centerX = (minX + maxX) / 2
      const centerZ = (minZ + maxZ) / 2
      
      // 偏移量 = -中心点 (将中心移动到原点)
      offsetX = -centerX
      offsetZ = -centerZ
      
      console.log(`[MapView3D] 自动对齐地图中心，偏移量: X=${offsetX.toFixed(2)}, Z=${offsetZ.toFixed(2)}`)
    }

    // 准备围墙数据（应用偏移）
    const boundaryData = JSON.parse(
      JSON.stringify({
        corners: boundarySettings.value.corners,
        wallHeight: boundarySettings.value.wallHeight,
        wallColor: boundarySettings.value.wallColor,
        wallOpacity: boundarySettings.value.wallOpacity
      })
    )
    
    if (boundaryData.corners) {
      boundaryData.corners.forEach((c: any) => {
        c.x += offsetX
        c.z += offsetZ
      })
    }

    // 准备地形数据（应用偏移）
    const terrainData = savedHeightMap ? JSON.parse(JSON.stringify(savedHeightMap)) : null
    if (terrainData) {
      terrainData.minX += offsetX
      terrainData.minZ += offsetZ
    }

    // 准备模型变换数据（应用偏移）
    const transformData = JSON.parse(JSON.stringify(modelTransform.value))
    transformData.positionX += offsetX
    transformData.positionZ += offsetZ

    // 准备最终保存的数据
    const data = {
      name,
      boundary: boundaryData,
      terrain: terrainData,
      modelTransform: transformData
    }

    const result = await window.api.mapConfig.save(data)
    if (result.success) {
      currentMapConfig.value = name
      newConfigName.value = ''
      await refreshMapConfigList()
      console.log('[MapView3D] 地图配置已保存:', name)
      alert('配置保存成功！')
    } else {
      alert('保存失败: ' + result.error)
    }
  } catch (error) {
    console.error('[MapView3D] 保存配置出错:', error)
    alert('保存出错')
  } finally {
    isSavingConfig.value = false
  }
}

/**
 * 加载指定的地图配置
 */
async function loadMapConfig(filename: string): Promise<void> {
  try {
    const result = await window.api.mapConfig.load(filename)
    if (result.success && result.config) {
      const config = result.config

      // 应用围墙设置
      boundarySettings.value.corners = config.boundary.corners
      boundarySettings.value.wallHeight = config.boundary.wallHeight
      boundarySettings.value.wallColor = config.boundary.wallColor
      boundarySettings.value.wallOpacity = config.boundary.wallOpacity

      // 更新围墙可视化
      if (boundarySettings.value.enabled) {
        updateBoundaryWalls()
        updateCornerHandles()
      }

      // 应用地形数据
      if (config.terrain) {
        savedHeightMap = config.terrain
        // 重建地形可视化
        rebuildScanHitPoints()
        updateSurfaceVisualization()
        console.log('[MapView3D] 地形数据已加载')
      }

      // 应用模型变换
      if (config.modelTransform) {
        modelTransform.value = config.modelTransform
        updateModelTransform()
        console.log('[MapView3D] 模型变换已恢复')
      }

      currentMapConfig.value = config.name
      console.log('[MapView3D] 地图配置已加载:', config.name)

      // 同时保存到普通设置（兼容旧逻辑）
      await saveBoundarySettings()
    } else {
      alert('加载失败: ' + result.error)
    }
  } catch (error) {
    console.error('[MapView3D] 加载配置出错:', error)
    alert('加载出错')
  }
}

/**
 * 删除地图配置
 */
async function deleteMapConfig(filename: string, name: string): Promise<void> {
  if (!confirm(`确定要删除配置 "${name}" 吗？`)) {
    return
  }

  try {
    const result = await window.api.mapConfig.delete(filename)
    if (result.success) {
      if (currentMapConfig.value === name) {
        currentMapConfig.value = null
      }
      await refreshMapConfigList()
      console.log('[MapView3D] 配置已删除:', name)
    } else {
      alert('删除失败: ' + result.error)
    }
  } catch (error) {
    console.error('[MapView3D] 删除配置出错:', error)
    alert('删除出错')
  }
}

/**
 * 加载已保存的地形数据（从 JSON 文件）
 */
async function loadSavedTerrainData(): Promise<void> {
  isLoadingTerrain.value = true
  try {
    const result = await window.api.loadTerrainData()
    if (result.success && result.data) {
      savedHeightMap = result.data

      // 重建可视化
      rebuildScanHitPoints()
      updateSurfaceVisualization()

      console.log('[MapView3D] 地形数据已从文件加载')
      alert('地形数据加载成功！')
    } else {
      alert('加载失败: ' + (result.error || '未找到地形数据'))
    }
  } catch (error) {
    console.error('[MapView3D] 加载地形数据出错:', error)
    alert('加载出错')
  } finally {
    isLoadingTerrain.value = false
  }
}

/**
 * 格式化配置日期
 */
function formatConfigDate(isoDate: string): string {
  try {
    const date = new Date(isoDate)
    return date.toLocaleDateString('zh-CN', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  } catch {
    return ''
  }
}

// ==================== 物理引擎功能 ====================

/**
 * 更新物理围墙
 * 无论围墙是否显示，只要物理引擎开启，就创建物理围墙
 */
function updateBoundaryPhysics(): void {
  if (!physicsSettings.value.enabled || !ammoWorld) return

  // 清除旧的物理围墙
  for (const body of boundaryPhysicsBodies) {
    ammoWorld.removeRigidBody(body)
  }
  boundaryPhysicsBodies = []

  const corners = boundarySettings.value.corners
  const height = boundarySettings.value.wallHeight
  const thickness = 0.5

  // 添加所有围墙
  for (let i = 0; i < corners.length; i++) {
    const start = new THREE.Vector3(corners[i].x, 0, corners[i].z)
    const end = new THREE.Vector3(
      corners[(i + 1) % corners.length].x,
      0,
      corners[(i + 1) % corners.length].z
    )
    const body = ammoWorld.createWall(start, end, height, thickness)
    if (body) {
      boundaryPhysicsBodies.push(body)
    }
  }
  console.log('[MapView3D] 物理围墙已更新')
}

function addBoundaryToPhysics(): void {
  // 此函数已废弃，使用 updateBoundaryPhysics 替代
  updateBoundaryPhysics()

  // 添加地面碰撞体
  if (ammoWorld) {
    groundBody = ammoWorld.createGround(100)
    console.log('[MapView3D] 地面已添加到 Ammo.js 物理世界')
  }
}

async function initPhysics(): Promise<void> {
  if (physicsSettings.value.enabled) return

  try {
    await initAmmoWorld()
    physicsSettings.value.enabled = true

    // 添加围墙和地面到物理世界
    addBoundaryToPhysics()

    console.log('[MapView3D] Ammo.js 物理引擎已启动')
  } catch (e) {
    console.error('物理引擎启动失败:', e)
    alert('物理引擎启动失败，请检查控制台日志')
  }
}

function stopPhysics(): void {
  physicsSettings.value.enabled = false

  if (ammoWorld) {
    ammoWorld.cleanup()
    ammoWorld = null
  }
  
  // 清空物理围墙列表
  boundaryPhysicsBodies = []

  console.log('[MapView3D] 物理引擎已停止')
}

async function initAmmoWorld(): Promise<void> {
  // 创建 Ammo.js 物理世界
  ammoWorld = new AmmoPhysicsWorld()
  await ammoWorld.init()
}

function updatePhysics(): void {
  if (!physicsSettings.value.enabled || !ammoWorld) return

  // Ammo.js 工具类已处理所有同步逻辑
  ammoWorld.update(1 / 60)

  // 同步 RobotManager 中的机器人位置
  const physicsObjects = ammoWorld.getObjects()
  physicsObjectCount.value = physicsObjects.length // 更新计数器

  for (const obj of physicsObjects) {
    if (obj.robotId && robotManager) {
      const robotObj = robotManager.getRobotObject(obj.robotId)
      if (robotObj) {
        robotObj.mesh.position.copy(obj.mesh.position)
        robotObj.mesh.quaternion.copy(obj.mesh.quaternion)
      }
    }
  }
}

function generatePhysicsTerrain(): void {
  if (!savedHeightMap || !ammoWorld) {
    alert('请先执行射线扫描以获取地形数据！')
    return
  }

  const { data, minX, minZ, stepX, stepZ, density } = savedHeightMap
  const minHeight = -50 // 底部基准

  // 构建顶点数据
  const vertices: number[] = []
  const indices: number[] = []

  // 构建顶点
  for (let i = 0; i <= density; i++) {
    for (let j = 0; j <= density; j++) {
      let h = data[i][j]
      if (h === -Infinity) h = minHeight
      const x = minX + i * stepX
      const z = minZ + j * stepZ
      vertices.push(x, h, z)
    }
  }

  // 构建索引
  const width = density + 1
  for (let i = 0; i < density; i++) {
    for (let j = 0; j < density; j++) {
      const p1 = i * width + j
      const p2 = i * width + (j + 1)
      const p3 = (i + 1) * width + j
      const p4 = (i + 1) * width + (j + 1)

      // Triangle 1: p1-p3-p2
      indices.push(p1, p3, p2)
      // Triangle 2: p2-p3-p4
      indices.push(p2, p3, p4)
    }
  }

  // 使用 Ammo.js 创建地形网格
  groundBody = ammoWorld.createTerrainMesh(new Float32Array(vertices), new Uint32Array(indices))

  console.log('[Ammo.js] 地形网格(BvhTriangleMesh)已生成')
}

// ==================== 机器人物理体 ====================
/**
 * 为机器人添加物理刚体
 * @param robotId 机器人ID
 * @param position 放置位置
 */
function addRobotPhysicsBody(robotId: string, position: THREE.Vector3): void {
  if (!robotManager || !ammoWorld) {
    console.warn('[物理] 物理系统未初始化')
    return
  }

  const robotData = robotManager.getRobot(robotId)
  if (!robotData) {
    console.warn(`[物理] 找不到机器人: ${robotId}`)
    return
  }

  const robotObj = robotManager.getRobotObject(robotId)
  if (!robotObj) {
    console.warn(`[物理] 找不到机器人对象: ${robotId}`)
    return
  }

  const mesh = robotObj.mesh
  const mass = drivingSettings.value.vehicleMass // 使用配置的质量

  // 使用 Ammo.js btRaycastVehicle 创建真实的四轮车辆
  ammoWorld.createVehicle(mesh, position, mass, robotId, {
    suspensionStiffness: drivingSettings.value.suspensionStiffness,
    suspensionDamping: drivingSettings.value.suspensionDamping,
    suspensionCompression: drivingSettings.value.suspensionCompression,
    suspensionRestLength: drivingSettings.value.suspensionRestLength,
    wheelRadius: drivingSettings.value.wheelRadius,
    wheelFriction: drivingSettings.value.wheelFriction,
    rollInfluence: drivingSettings.value.rollInfluence,
    linearDamping: drivingSettings.value.linearDamping,
    angularDamping: drivingSettings.value.angularDamping
  })
  console.log(`[物理] 为机器人 ${robotId} 添加 Ammo.js 车辆物理体，质量: ${mass}kg`)
}

// ==================== 返回 Dashboard ====================
function goBack(): void {
  // 这里可以使用路由导航或发射事件
  window.history.back()
}

// ==================== 机器人管理 ====================

/**
 * 处理射击逻辑
 */
function handleShooting(_event: MouseEvent): void {
  if (!drivingRobotId.value || !robotManager || !ammoWorld || !scene) return

  const robotObj = robotManager.getRobotObject(drivingRobotId.value)
  if (!robotObj) return

  // 获取机器人位置和旋转
  const robotMesh = robotObj.mesh
  
  // 获取云台和枪管
  const gimbalYaw = robotMesh.getObjectByName('gimbal_yaw')
  const gimbalPitch = gimbalYaw?.getObjectByName('gimbal_pitch')
  const gimbalRoll = gimbalPitch?.getObjectByName('gimbal_roll')
  const barrel = gimbalRoll?.getObjectByName('barrel')

  if (!barrel) return

  // 枪口位置（枪管末端）
  const muzzlePos = new THREE.Vector3(0, 0.175, 0) // 枪管长度的一半
  muzzlePos.applyMatrix4(barrel.matrixWorld)

  // 枪口方向
  const direction = new THREE.Vector3(0, 1, 0)
  direction.applyQuaternion(barrel.getWorldQuaternion(new THREE.Quaternion()))

  // 初始速度
  const speed = drivingSettings.value.launchSpeed
  const velocity = direction.multiplyScalar(speed)

  // 加上机器人自身的速度
  const physicsObj = ammoWorld.getObjectByRobotId(drivingRobotId.value)
  if (physicsObj && physicsObj.body) {
    const bodyVel = physicsObj.body.getLinearVelocity()
    velocity.add(new THREE.Vector3(bodyVel.x(), bodyVel.y(), bodyVel.z()))
  }

  // 根据弹丸类型选择物理参数和碰撞参数
  const ammoType = drivingSettings.value.ammoType === '42mm' ? AMMO_42MM : AMMO_17MM
  const collisionType = drivingSettings.value.ammoType === '42mm' ? AMMO_42MM_COLLISION : AMMO_17MM_COLLISION

  // 发射
  ammoWorld.shootProjectile(muzzlePos, velocity, scene, ammoType, collisionType)
  console.log('[MapView3D] 发射弹丸', { pos: muzzlePos, vel: velocity, type: drivingSettings.value.ammoType })
}

/**
 * Canvas 点击事件 - 用于放置机器人或射击
 */
function onCanvasClick(event: MouseEvent): void {
  // 1. 驾驶模式下点击发射
  if (drivingRobotId.value && physicsSettings.value.enabled) {
    handleShooting(event)
    return
  }

  if (!isRobotPlacementMode.value || !robotManager || !ammoWorld) return

  const mouse = getMousePosition(event)
  raycaster.setFromCamera(mouse, camera)

  // 射线检测地面
  const groundIntersects = raycaster.intersectObjects([groundPlane!], false)
  if (groundIntersects.length > 0) {
    const point = groundIntersects[0].point
    const robotId = robotManager.addRobot(point, 'blue')

    // 如果物理引擎启用，为机器人添加物理体
    if (physicsSettings.value.enabled) {
      addRobotPhysicsBody(robotId, point)
    }

    console.log(`[MapView3D] 放置机器人: ${robotId}`)
  }
}

/**
 * Canvas 右键菜单事件 - 显示机器人配置菜单
 */
function onCanvasContextMenu(event: MouseEvent): void {
  if (!robotManager) return

  const mouse = getMousePosition(event)
  const selectedRobotData = robotManager.selectRobot(mouse)

  if (selectedRobotData) {
    robotContextMenu.value.visible = true
    robotContextMenu.value.position = { x: event.clientX, y: event.clientY }
    robotContextMenu.value.data = selectedRobotData
  } else {
    robotContextMenu.value.visible = false
  }
}

/**
 * 切换机器人放置模式
 */
function toggleRobotPlacementMode(): void {
  console.log(`[MapView3D] 机器人放置模式: ${isRobotPlacementMode.value}`)
}

/**
 * 生成物理测试球体
 */
function spawnPhysicsBall(): void {
  if (!ammoWorld || !physicsSettings.value.enabled) {
    console.warn('[MapView3D] 物理引擎未启用，无法生成测试球体')
    return
  }

  // 在场景中心上方随机位置生成球体
  const spawnPos = new THREE.Vector3(
    (Math.random() - 0.5) * 4, // X: -2 到 2
    5 + Math.random() * 3, // Y: 5 到 8 (空中)
    (Math.random() - 0.5) * 4 // Z: -2 到 2
  )

  // 创建视觉网格
  const ballRadius = 0.3
  const geometry = new THREE.SphereGeometry(ballRadius, 16, 16)
  const material = new THREE.MeshStandardMaterial({
    color: Math.random() * 0xffffff,
    metalness: 0.3,
    roughness: 0.7
  })
  const ballMesh = new THREE.Mesh(geometry, material)
  ballMesh.castShadow = true
  ballMesh.receiveShadow = true
  ballMesh.position.copy(spawnPos)
  scene.add(ballMesh)

  // 给球体一个初始速度
  const randomVel = new THREE.Vector3(
    (Math.random() - 0.5) * 4,
    Math.random() * 2 + 1,
    (Math.random() - 0.5) * 4
  )

  // 使用 Ammo.js 创建球体物理
  ammoWorld.createBall(ballMesh, spawnPos, ballRadius, 1.0, randomVel)

  console.log('[MapView3D] 生成测试球体')
}

function closeRobotContextMenu(): void {
  robotContextMenu.value.visible = false
  robotContextMenu.value.data = null
}

function handleRobotUpdate(updatedData: RobotData): void {
  if (robotManager) {
    robotManager.updateRobot(updatedData.id, updatedData)
  }
  closeRobotContextMenu()
}

function handleRobotDelete(id: string): void {
  if (robotManager) {
    robotManager.removeRobot(id)
  }
  closeRobotContextMenu()
}

function handleRobotDrive(id: string): void {
  if (!robotManager) return

  console.log(`[驾驶模式] 准备进入驾驶模式，机器人ID: ${id}`)
  console.log(`[驾驶模式] 物理引擎启用状态: ${physicsSettings.value.enabled}`)

  // 如果物理引擎已启用，设置驾驶回调
  if (physicsSettings.value.enabled) {
    console.log('[驾驶模式] 设置物理驾驶回调')
    robotManager.setDriveInputCallback(handleRobotDriveInput)
  } else {
    console.log('[驾驶模式] 物理引擎未启用，使用非物理模式')
    robotManager.setDriveInputCallback(null)
  }

  robotManager.enterDrivingMode(id)
  closeRobotContextMenu()

  // **关键修复**：强制 canvas 容器获得焦点，确保键盘事件能被捕获
  // 使用 nextTick 确保驾驶面板渲染完成后再设置焦点
  nextTick(() => {
    if (canvasContainer.value) {
      canvasContainer.value.focus()
      console.log('[驾驶模式] Canvas 容器已获得焦点')
      console.log('[驾驶模式] document.activeElement:', document.activeElement)
    }
  })

  // 提示退出驾驶模式
  console.log('[驾驶模式] 进入驾驶模式成功，按 ESC 退出')
}

/**
 * 处理机器人驾驶输入 - 将力应用到物理体
 */
function handleRobotDriveInput(
  robotId: string,
  input: { forward: number; strafe: number; turn: number; boost: boolean }
): void {
  if (!ammoWorld) {
    console.warn('[驾驶输入] Ammo.js 物理引擎未初始化')
    return
  }

  // 查找对应的物理体
  const physicsObj = ammoWorld.getObjectByRobotId(robotId)
  if (!physicsObj) {
    console.warn(`[驾驶输入] 找不到机器人 ${robotId} 的物理体`)
    return
  }

  // 使用 Ammo.js btRaycastVehicle 的驾驶控制
  ammoWorld.driveVehicle(physicsObj, input, {
    motorPower: drivingSettings.value.motorPower,
    motorTorque: drivingSettings.value.motorTorque,
    powerPercent: drivingSettings.value.powerPercent,
    turnSensitivity: drivingSettings.value.turnSensitivity,
    vehicleMass: drivingSettings.value.vehicleMass,
    linearDamping: drivingSettings.value.linearDamping,
    angularDamping: drivingSettings.value.angularDamping
  })
}

/**
 * 全局键盘按下事件处理
 */
function onKeyDown(event: KeyboardEvent): void {
  console.log(`[MapView3D] KeyDown event: ${event.key}`)
  console.log(`[MapView3D] event.target:`, event.target)
  console.log(`[MapView3D] document.activeElement:`, document.activeElement)

  // 驾驶模式下的特殊处理：即使焦点在输入框，也要处理驾驶按键
  const isDrivingMode = robotManager?.getDrivingRobotId()
  const drivingKeys = ['w', 'a', 's', 'd', 'q', 'e', 'shift', 'escape']
  const isDrivingKey = drivingKeys.includes(event.key.toLowerCase())

  // 检查是否需要忽略输入框按键
  const activeElement = document.activeElement
  const isInputElement =
    activeElement &&
    (activeElement.tagName === 'INPUT' ||
      activeElement.tagName === 'TEXTAREA' ||
      activeElement.getAttribute('contenteditable') === 'true')

  // 如果是输入框，但不在驾驶模式或不是驾驶按键，则忽略
  if (isInputElement) {
    // 如果是 ESC，允许退出驾驶模式
    if (event.key === 'Escape') {
       // let it pass to the ESC handler below
    } else {
       console.log('[MapView3D] 忽略输入框按键')
       return
    }
  }

  // 如果在驾驶模式，将按键传给 RobotManager
  if (isDrivingMode && robotManager) {
    console.log('[MapView3D] 在驾驶模式，传递按键给 RobotManager')
    robotManager.processKeyDown(event.key)

    // 阻止 WASD/QE/Shift 的默认行为
    if (isDrivingKey) {
      console.log(`[MapView3D] 阻止驾驶按键 ${event.key} 的默认行为`)
      event.preventDefault()
      event.stopPropagation() // 阻止事件冒泡，防止被其他处理器拦截
    }
  } else {
    console.log('[MapView3D] 不在驾驶模式')
  }

  // ESC 退出驾驶模式
  if (event.key === 'Escape' && isDrivingMode && robotManager) {
    const drivingId = robotManager.getDrivingRobotId()
    if (drivingId) {
      robotManager.exitDrivingMode()
      robotManager.setDriveInputCallback(null)
      drivingRobotId.value = null
      console.log('已退出驾驶模式')
    }
    event.preventDefault()
  }
}

/**
 * 全局键盘松开事件处理
 */
function onKeyUp(event: KeyboardEvent): void {
  // 驾驶模式下的特殊处理：即使焦点在输入框，也要处理驾驶按键
  const isDrivingMode = robotManager?.getDrivingRobotId()
  const drivingKeys = ['w', 'a', 's', 'd', 'q', 'e', 'shift']
  const isDrivingKey = drivingKeys.includes(event.key.toLowerCase())

  // 检查是否需要忽略输入框按键
  const activeElement = document.activeElement
  const isInputElement =
    activeElement &&
    (activeElement.tagName === 'INPUT' ||
      activeElement.tagName === 'TEXTAREA' ||
      activeElement.getAttribute('contenteditable') === 'true')

  // 如果是输入框，但不在驾驶模式或不是驾驶按键，则忽略
  if (isInputElement && !(isDrivingMode && isDrivingKey)) {
    return
  }

  // 如果在驾驶模式，将按键传给 RobotManager
  if (isDrivingMode && robotManager) {
    robotManager.processKeyUp(event.key)

    // 阻止驾驶按键的默认行为
    if (isDrivingKey) {
      event.preventDefault()
      event.stopPropagation()
    }
  }
}

// ==================== 生命周期钩子 ====================

onMounted(async () => {
  console.log('[MapView3D] onMounted 开始')
  console.log('[MapView3D] canvasContainer.value 初始状态:', canvasContainer.value)

  if (!canvasContainer.value) {
    errorMessage.value = '无法找到 Canvas 容器，渲染已停止。'
    console.error('[MapView3D] canvasContainer.value 为 null')
    return
  }

  // 添加全局键盘事件监听器
  console.log('[MapView3D] 注册全局键盘事件监听器')
  window.addEventListener('keydown', onKeyDown, true) // 使用捕获阶段
  window.addEventListener('keyup', onKeyUp, true) // 使用捕获阶段
  console.log('[MapView3D] 键盘事件监听器已注册')

  // 测试：手动触发一个按键检测
  window.addEventListener(
    'keydown',
    (e) => {
      console.log(
        '[原始 keydown 事件]',
        e.key,
        'target:',
        e.target,
        'currentTarget:',
        e.currentTarget
      )
    },
    true
  )

  try {
    loadingMessage.value = '正在初始化场景...'
    loadingStatus.value = '加载中'
    loadingStatusClass.value = 'status-loading'

    // 等待下一帧，确保 DOM 完全渲染
    await new Promise((resolve) => requestAnimationFrame(resolve))

    console.log('[MapView3D] 准备调用 initScene()')
    console.log('[MapView3D] canvasContainer.value:', canvasContainer.value)

    // 初始化 Three.js 场景
    initScene()
    console.log('[MapView3D] Three.js 场景已初始化')

    loadingMessage.value = '正在加载物理引擎...'

    // 初始化物理引擎
    await initAmmoWorld()
    physicsSettings.value.enabled = true

    console.log('[MapView3D] Ammo.js 物理引擎已启动')

    // 加载模型
    loadingMessage.value = '正在加载地图模型...'
    await loadModel()

    // 加载围墙设置
    await loadBoundarySettings()

    // 刷新配置列表
    await refreshMapConfigList()

    // 开始动画循环
    console.log('[MapView3D] 准备启动动画循环')
    console.log('[MapView3D] renderer:', renderer)
    console.log('[MapView3D] scene:', scene)
    console.log('[MapView3D] camera:', camera)
    animate()

    console.log('[MapView3D] 地图视图初始化完成')
  } catch (error) {
    console.error('[MapView3D] 初始化失败:', error)
    errorMessage.value = '初始化失败，请检查控制台日志'
    isLoading.value = false
  }
})

onUnmounted(() => {
  // 移除全局键盘事件监听器
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('keyup', onKeyUp)

  if (animationFrameId) {
    cancelAnimationFrame(animationFrameId)
  }

  window.removeEventListener('resize', handleResize)

  // 清理场景对象
  if (scene) {
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (obj.geometry) obj.geometry.dispose()
        if (obj.material) {
          if (Array.isArray(obj.material)) {
            obj.material.forEach(m => m.dispose())
          } else {
            obj.material.dispose()
          }
        }
      }
    })
  }

  if (renderer) {
    renderer.dispose()
  }

  if (orbitControls) {
    orbitControls.dispose()
  }

  if (robotManager) {
    robotManager.dispose()
  }

  // 清理物理引擎
  if (ammoWorld) {
    ammoWorld.cleanup()
  }

  // 清理删除模式高亮指示器
  removeDeleteHighlight()
  
  console.log('[性能] 3D场景资源已清理')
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

/* 浮动返回按钮 */
.floating-back-button {
  position: absolute;
  top: 16px;
  left: 16px;
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(10, 14, 26, 0.8);
  backdrop-filter: blur(10px);
  border: 1px solid rgba(255, 255, 255, 0.15);
  border-radius: 10px;
  color: rgba(255, 255, 255, 0.8);
  cursor: pointer;
  transition: all 0.2s;
  z-index: 100;
}

.floating-back-button:hover {
  background: rgba(59, 130, 246, 0.2);
  border-color: rgba(59, 130, 246, 0.5);
  color: #3b82f6;
  transform: translateX(-2px);
}

/* Canvas 容器 */
.canvas-container {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  width: 100%;
  height: 100vh;
  outline: none; /* 移除焦点轮廓 */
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

.info-value.warning {
  color: #ef4444;
  font-weight: 600;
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

.number-input::placeholder {
  color: rgba(255, 255, 255, 0.3);
}

.save-btn {
  background: rgba(34, 197, 94, 0.1) !important;
  border-color: rgba(34, 197, 94, 0.3) !important;
  color: #22c55e !important;
}

.save-btn:hover:not(:disabled) {
  background: rgba(34, 197, 94, 0.2) !important;
  border-color: rgba(34, 197, 94, 0.5) !important;
}

.terrain-load-section {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid rgba(255, 255, 255, 0.1);
}

/* ==================== 驾驶设置面板（HudPanel 内样式）==================== */
.camera-toggle-section {
  margin-bottom: 16px;
  padding-bottom: 12px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.camera-toggle {
  display: flex;
  gap: 6px;
  background: rgba(0, 0, 0, 0.3);
  border-radius: 6px;
  padding: 3px;
}

.toggle-btn {
  flex: 1;
  padding: 6px 12px;
  font-size: 12px;
  background: transparent;
  border: none;
  color: rgba(255, 255, 255, 0.5);
  border-radius: 4px;
  cursor: pointer;
  transition: all 0.2s;
  font-weight: 500;
}

.toggle-btn:hover {
  color: rgba(255, 255, 255, 0.8);
  background: rgba(255, 255, 255, 0.05);
}

.toggle-btn.active {
  background: rgba(59, 130, 246, 0.3);
  color: #3b82f6;
}

.driving-info {
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px solid rgba(255, 255, 255, 0.1);
}

.mode-btn {
  padding: 6px 12px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: 4px;
  color: rgba(255, 255, 255, 0.6);
  font-size: 12px;
  cursor: pointer;
  transition: all 0.2s;
}

.mode-btn:hover {
  background: rgba(255, 255, 255, 0.1);
  border-color: rgba(59, 130, 246, 0.5);
  color: rgba(255, 255, 255, 0.8);
}

.mode-btn.active {
  background: rgba(59, 130, 246, 0.2);
  border-color: #3b82f6;
  color: #3b82f6;
  font-weight: 600;
}

.key-hints {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 11px;
  color: rgba(255, 255, 255, 0.5);
  justify-content: center;
}

.key-hints kbd {
  display: inline-block;
  padding: 3px 7px;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: 4px;
  font-family: 'Courier New', monospace;
  font-size: 11px;
  color: rgba(255, 255, 255, 0.8);
  font-weight: 600;
}

/* 地图配置列表样式 */
.config-list-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 12px;
  background: rgba(59, 130, 246, 0.1);
  border-radius: 6px;
  cursor: pointer;
  transition: background 0.2s;
  margin-bottom: 8px;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.9);
}

.config-list-header:hover {
  background: rgba(59, 130, 246, 0.15);
}

.expand-icon {
  transition: transform 0.3s ease;
}

.expand-icon.expanded {
  transform: rotate(180deg);
}

.config-list {
  max-height: 300px;
  overflow-y: auto;
  margin-bottom: 12px;
  padding: 4px;
}

.config-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 10px;
  background: rgba(17, 24, 39, 0.6);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 4px;
  margin-bottom: 6px;
  transition: all 0.2s;
  cursor: pointer;
}

.config-item:hover {
  background: rgba(59, 130, 246, 0.1);
  border-color: rgba(59, 130, 246, 0.3);
}

.config-item.active {
  background: rgba(59, 130, 246, 0.2);
  border-color: rgba(59, 130, 246, 0.5);
}

.config-info {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 1;
}

.config-item-name {
  font-size: 13px;
  color: rgba(255, 255, 255, 0.9);
  font-weight: 500;
}

.config-item-date {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.4);
}

.config-delete-btn {
  background: none;
  border: none;
  padding: 4px;
  cursor: pointer;
  color: rgba(239, 68, 68, 0.6);
  transition: color 0.2s;
  display: flex;
  align-items: center;
  justify-content: center;
}

.config-delete-btn:hover {
  color: rgba(239, 68, 68, 1);
}

.config-empty {
  padding: 20px;
  text-align: center;
  color: rgba(255, 255, 255, 0.4);
  font-size: 12px;
}

.save-config-panel {
  margin-bottom: 12px;
}

.config-name-input {
  width: 100%;
  padding: 8px 10px;
  background: rgba(0, 0, 0, 0.3);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 4px;
  color: #fff;
  font-size: 13px;
  margin-bottom: 8px;
  outline: none;
  transition: border-color 0.2s;
}

.config-name-input:focus {
  border-color: rgba(59, 130, 246, 0.5);
}

.config-name-input::placeholder {
  color: rgba(255, 255, 255, 0.3);
}

.button-group {
  display: flex;
  gap: 8px;
}

.save-btn {
  flex: 1;
  background: rgba(59, 130, 246, 0.2);
  border: 1px solid rgba(59, 130, 246, 0.3);
}

.save-btn:hover:not(:disabled) {
  background: rgba(59, 130, 246, 0.3);
}

.secondary-btn {
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.1);
}

.secondary-btn:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.1);
}

.terrain-load-section {
  margin-top: 8px;
}
</style>

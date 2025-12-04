import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import {
  calculateAerodynamicForce,
  AMMO_42MM,
  AMMO_17MM,
  AMMO_42MM_COLLISION,
  AMMO_17MM_COLLISION,
  ProjectileProperties,
  ProjectileCollisionProperties
} from '../../utils/aerodynamic'

export interface RobotData {
  id: string
  name: string
  team: 'red' | 'blue'
  hp: number
  maxHp: number
  ammo: number
  speed: number
  mass: number // 物理质量 (kg)
}

interface RobotObject {
  mesh: THREE.Group
  data: RobotData
  selectionParticles: THREE.Points
  velocity: THREE.Vector3
  rotationVelocity: number
}

// 回调类型定义：用于将驾驶输入传递给物理引擎
export type DriveInputCallback = (
  robotId: string,
  input: {
    forward: number // 前进力 (-1 到 1)
    strafe: number // 横移力 (-1 到 1)
    turn: number // 转向力 (-1 到 1)
    boost: boolean // 是否加速
  }
) => void

// 驾驶状态变化回调
export type DrivingStateCallback = (robotId: string | null) => void

export class RobotManager {
  private scene: THREE.Scene
  private camera: THREE.PerspectiveCamera
  private controls: OrbitControls
  private robots: Map<string, RobotObject> = new Map()

  private selectedRobotId: string | null = null
  private drivingRobotId: string | null = null

  // 驾驶输入回调（物理引擎模式下使用）
  private driveInputCallback: DriveInputCallback | null = null
  private usePhysicsDriving: boolean = false

  // 驾驶状态变化回调（通知 Vue 组件）
  private drivingStateCallback: DrivingStateCallback | null = null

  // 第三人称相机跟随状态
  private currentCameraYaw: number = 0

  // Input state
  private keys = {
    w: false,
    a: false,
    s: false,
    d: false,
    q: false,
    e: false,
    shift: false
  }

  // 键盘事件处理器（绑定到 this）
  private boundKeyDownHandler: (event: KeyboardEvent) => void
  private boundKeyUpHandler: (event: KeyboardEvent) => void

  // 鼠标控制云台
  private mouseControlEnabled: boolean = false // 左Alt键控制
  private gimbalYawAngle: number = 0 // 云台Yaw角度（弧度）
  private gimbalPitchAngle: number = 0 // 云台Pitch角度（弧度）
  private gimbalYawTarget: number = 0 // 云台目标Yaw角度（带阻尼）
  private gimbalPitchTarget: number = 0 // 云台目标Pitch角度（带阻尼）
  private chassisFollowMode: 'speed' | 'angle' | 'off' = 'angle' // 底盘跟随模式
  // PID 底盘跟随（部分变量暂未使用，保留用于将来扩展）
  // @ts-expect-error - 暂未使用，预留用于将来 PID 控制
  private chassisYawTarget: number = 0 // 底盘目标Yaw角度
  // @ts-expect-error - 暂未使用，预留用于将来 PID 控制
  private chassisYawCurrent: number = 0 // 底盘当前Yaw角度
  private chassisPID_kP: number = 0.15 // PID比例系数（降低到0.15，避免震荡）
  // @ts-expect-error - 只写不读，预留用于完整 PID 实现
  private chassisPID_kI: number = 0.0 // PID积分系数
  // @ts-expect-error - 只写不读，预留用于完整 PID 实现
  private chassisPID_kD: number = 0.0 // PID微分系数（暂不使用）
  // @ts-expect-error - 只写不读，预留用于完整 PID 实现
  private chassisPID_integral: number = 0 // PID积分累积
  // @ts-expect-error - 只写不读，预留用于完整 PID 实现
  private chassisPID_lastError: number = 0 // PID上次误差
  private gimbalMouseDamping: number = 0.15 // 云台鼠标阻尼
  // @ts-expect-error - 只写不读，预留用于鼠标增量计算
  private lastMouseX: number = 0
  // @ts-expect-error - 只写不读，预留用于鼠标增量计算
  private lastMouseY: number = 0
  private boundMouseMoveHandler: (event: MouseEvent) => void
  private boundMouseDownHandler: (event: MouseEvent) => void

  // 弹道线
  private showTrajectory: boolean = false
  private trajectoryLine: THREE.Line | null = null
  private launchSpeed: number = 16.5 // 发射初速 (m/s)
  private currentAmmoType: ProjectileProperties = AMMO_42MM
  private currentAmmoCollision: ProjectileCollisionProperties = AMMO_42MM_COLLISION

  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera, controls: OrbitControls) {
    this.scene = scene
    this.camera = camera
    this.controls = controls

    // 初始化弹道线
    const geometry = new THREE.BufferGeometry()
    const material = new THREE.LineBasicMaterial({ color: 0x00ff00, transparent: true, opacity: 0.6 })
    this.trajectoryLine = new THREE.Line(geometry, material)
    this.trajectoryLine.frustumCulled = false // 避免视锥剔除导致消失
    this.trajectoryLine.visible = false
    this.scene.add(this.trajectoryLine)

    // 绑定键盘事件处理器
    this.boundKeyDownHandler = this.handleKeyDown.bind(this)
    this.boundKeyUpHandler = this.handleKeyUp.bind(this)

    // 绑定鼠标事件处理器
    this.boundMouseMoveHandler = this.handleMouseMove.bind(this)
    this.boundMouseDownHandler = this.handleMouseDown.bind(this)
  }

  /**
   * 内部键盘按下处理器
   */
  private handleKeyDown(event: KeyboardEvent): void {
    if (!this.drivingRobotId) return

    const key = event.key.toLowerCase()
    console.log(`[RobotManager] 内部 keydown: ${event.key} -> ${key}`)

    // 左Alt键切换鼠标控制状态
    if (event.key === 'Alt' && event.location === KeyboardEvent.DOM_KEY_LOCATION_LEFT) {
      this.mouseControlEnabled = !this.mouseControlEnabled
      console.log(`[RobotManager] 鼠标控制云台: ${this.mouseControlEnabled ? '禁用' : '启用'}`)
      event.preventDefault()
      event.stopPropagation()
      return
    }

    // ESC键退出驾驶模式
    if (key === 'escape') {
      this.exitDrivingMode()
      event.preventDefault()
      event.stopPropagation()
      return
    }

    // C键回中视角
    if (key === 'c') {
      this.resetCameraToCenter()
      event.preventDefault()
      event.stopPropagation()
      return
    }

    if (key in this.keys) {
      ;(this.keys as any)[key] = true
      console.log(`[RobotManager] 设置 this.keys.${key} = true`)
      console.log(`[RobotManager] 当前 keys 状态:`, JSON.stringify(this.keys))
      event.preventDefault()
      event.stopPropagation()
    }
  }

  /**
   * 鼠标移动处理器 - 控制云台
   */
  private handleMouseMove(event: MouseEvent): void {
    if (!this.drivingRobotId || this.mouseControlEnabled) return // Alt按下时禁用

    const deltaX = event.movementX
    const deltaY = event.movementY

    // 只更新云台目标角度（鼠标灵敏度）
    const sensitivity = 0.002
    this.gimbalYawTarget -= deltaX * sensitivity // 左右旋转
    this.gimbalPitchTarget += deltaY * sensitivity // 上下俯仰（鼠标上移抬高视角）

    // 限制Pitch目标角度（-60度到+60度，增大仰角）
    const maxPitch = Math.PI / 3
    this.gimbalPitchTarget = Math.max(-maxPitch, Math.min(maxPitch, this.gimbalPitchTarget))
    
    // 不在这里应用阻尼，统一在updateGimbalRotation中处理
  }

  /**
   * 鼠标点击处理器 - 初始化鼠标位置
   */
  private handleMouseDown(event: MouseEvent): void {
    if (!this.drivingRobotId || this.mouseControlEnabled) return
    this.lastMouseX = event.clientX
    this.lastMouseY = event.clientY
  }

  /**
   * 内部键盘松开处理器
   */
  private handleKeyUp(event: KeyboardEvent): void {
    if (!this.drivingRobotId) return

    const key = event.key.toLowerCase()
    if (key in this.keys) {
      ;(this.keys as any)[key] = false
      event.preventDefault()
      event.stopPropagation()
    }
  }

  /**
   * 设置驾驶输入回调（物理引擎模式下调用）
   */
  public setDriveInputCallback(callback: DriveInputCallback | null): void {
    this.driveInputCallback = callback
    this.usePhysicsDriving = callback !== null
  }

  /**
   * 设置驾驶状态变化回调（通知 Vue 组件状态变化）
   */
  public setDrivingStateCallback(callback: DrivingStateCallback | null): void {
    this.drivingStateCallback = callback
  }

  /**
   * 获取当前驾驶的机器人ID
   */
  public getDrivingRobotId(): string | null {
    return this.drivingRobotId
  }

  public dispose(): void {
    this.robots.forEach((robot) => {
      this.scene.remove(robot.mesh)
    })
    this.robots.clear()
  }

  /**
   * 处理按键按下 - 可从外部调用
   */
  public processKeyDown(keyName: string): boolean {
    // 只在驾驶模式下处理键盘输入
    if (!this.drivingRobotId) return false

    const key = keyName.toLowerCase()
    console.log(`[RobotManager] processKeyDown: ${keyName} -> ${key}`)
    console.log(`[RobotManager] key in this.keys: ${key in this.keys}`)

    if (key in this.keys) {
      this.keys[key as keyof typeof this.keys] = true
      console.log(`[RobotManager] 设置 this.keys.${key} = true`)
      console.log(`[RobotManager] 当前 keys 状态:`, this.keys)
      return true
    }
    // Exit driving mode on ESC
    if (keyName === 'Escape') {
      this.exitDrivingMode()
      return true
    }
    return false
  }

  /**
   * 处理按键释放 - 可从外部调用
   */
  public processKeyUp(keyName: string): boolean {
    // 只在驾驶模式下处理键盘输入
    if (!this.drivingRobotId) return false

    const key = keyName.toLowerCase()
    if (key in this.keys) {
      this.keys[key as keyof typeof this.keys] = false
      return true
    }
    return false
  }

  public addRobot(position: THREE.Vector3, team: 'red' | 'blue' = 'blue'): string {
    const id = `robot_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`

    // Create Robot Group
    const group = new THREE.Group()
    group.position.copy(position)
    // Lift it up a bit so it sits on ground
    group.position.y += 0.225

    // ========== 1. 底盘 (Chassis: 600mm×450mm×150mm) ==========
    const chassisGeometry = new THREE.BoxGeometry(0.45, 0.15, 0.6)
    const color = team === 'red' ? 0xff4444 : 0x4444ff
    const chassisMaterial = new THREE.MeshStandardMaterial({ color: color, roughness: 0.7 })
    const chassis = new THREE.Mesh(chassisGeometry, chassisMaterial)
    chassis.name = 'chassis'
    chassis.castShadow = true
    chassis.receiveShadow = true
    chassis.position.y = 0.15
    group.add(chassis)

    // ========== 2. 麦克纳姆轮 (Mecanum Wheels) ==========
    // 麦克纳姆轮特征：轮子上有45度滚轮
    const wheelRadius = 0.1
    const wheelWidth = 0.08
    const wheelPositions = [
      { x: -0.25, z: -0.22, name: 'wheel_fl' }, // 前左
      { x: 0.25, z: -0.22, name: 'wheel_fr' }, // 前右
      { x: -0.25, z: 0.22, name: 'wheel_bl' }, // 后左
      { x: 0.25, z: 0.22, name: 'wheel_br' } // 后右
    ]

    wheelPositions.forEach((pos, index) => {
      const wheelGroup = new THREE.Group()
      wheelGroup.name = pos.name

      // 主轮体（需要能旋转的部分）
      const rotatingPart = new THREE.Group()
      rotatingPart.name = 'rotating_part'
      wheelGroup.add(rotatingPart)

      const wheelGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, wheelWidth, 16)
      const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111111 })
      const wheel = new THREE.Mesh(wheelGeo, wheelMat)
      wheel.rotation.z = Math.PI / 2
      wheel.castShadow = true
      rotatingPart.add(wheel)

      // 麦克纳姆滚轮方向：前左(0)和后右(3)为左斜(-45度)，前右(1)和后左(2)为右斜(+45度)
      const isLeftDiagonal = index === 0 || index === 3 // 前左或后右
      const rollerAngle = isLeftDiagonal ? -Math.PI / 4 : Math.PI / 4

      const rollerGeo = new THREE.CylinderGeometry(0.015, 0.015, wheelWidth * 0.9, 6)
      const rollerMat = new THREE.MeshStandardMaterial({ color: 0x666666 })
      const rollerCount = 8
      for (let i = 0; i < rollerCount; i++) {
        const angle = (i / rollerCount) * Math.PI * 2
        const roller = new THREE.Mesh(rollerGeo, rollerMat)
        roller.position.x = Math.cos(angle) * wheelRadius * 0.85
        roller.position.y = Math.sin(angle) * wheelRadius * 0.85
        roller.rotation.x = rollerAngle // 左斜或右斜
        roller.rotation.z = Math.PI / 2
        rotatingPart.add(roller)
      }

      wheelGroup.position.set(pos.x, 0.1, pos.z)
      group.add(wheelGroup)
    })

    // ========== 3. 三轴云台 (Gimbal) ==========
    // Yaw轴（底座）
    const gimbalYaw = new THREE.Group()
    gimbalYaw.name = 'gimbal_yaw'
    gimbalYaw.position.y = 0.3
    group.add(gimbalYaw)

    const yawBaseGeo = new THREE.CylinderGeometry(0.08, 0.1, 0.1, 16)
    const gimbalMat = new THREE.MeshStandardMaterial({ color: 0x222222 })
    const yawBase = new THREE.Mesh(yawBaseGeo, gimbalMat)
    yawBase.castShadow = true
    gimbalYaw.add(yawBase)

    // Pitch轴（中间框架）
    const gimbalPitch = new THREE.Group()
    gimbalPitch.name = 'gimbal_pitch'
    gimbalPitch.position.y = 0.08
    gimbalYaw.add(gimbalPitch)

    const pitchFrameGeo = new THREE.BoxGeometry(0.18, 0.06, 0.25)
    const pitchFrame = new THREE.Mesh(pitchFrameGeo, gimbalMat)
    pitchFrame.castShadow = true
    gimbalPitch.add(pitchFrame)

    // Roll轴（内框架，通常不旋转，但保留结构）
    const gimbalRoll = new THREE.Group()
    gimbalRoll.name = 'gimbal_roll'
    gimbalRoll.position.y = 0.03
    gimbalPitch.add(gimbalRoll)

    // ========== 4. 枪管 (挂载在云台上) ==========
    const barrelGeometry = new THREE.CylinderGeometry(0.025, 0.025, 0.35)
    const barrelMaterial = new THREE.MeshStandardMaterial({ color: 0x0a0a0a })
    const barrel = new THREE.Mesh(barrelGeometry, barrelMaterial)
    barrel.name = 'barrel'
    barrel.rotation.x = -Math.PI / 2
    barrel.position.set(0, 0, -0.2) // 枪管向前伸出
    barrel.castShadow = true
    gimbalRoll.add(barrel)

    // 枪管准星指示器（用于第一人称视角定位）
    const sightMarker = new THREE.Mesh(
      new THREE.SphereGeometry(0.02),
      new THREE.MeshBasicMaterial({ color: 0x00ff00, transparent: true, opacity: 0 })
    )
    sightMarker.name = 'sight_marker'
    sightMarker.position.set(0, 0.08, -0.1) // 枪管上方
    gimbalRoll.add(sightMarker)

    // 5. Selection Particles (Edge Glow)
    // Create edges geometry from chassis
    const edges = new THREE.EdgesGeometry(chassisGeometry)
    // Create points
    const particlesMaterial = new THREE.PointsMaterial({
      color: 0x00ffff,
      size: 0.05,
      transparent: true,
      opacity: 0, // Hidden by default
      sizeAttenuation: true,
      depthTest: false // Always visible on top when selected
    })
    const particles = new THREE.Points(edges, particlesMaterial)
    particles.position.copy(chassis.position) // Sync position with chassis
    group.add(particles)

    // Add to scene
    this.scene.add(group)

    // Store robot data
    const robotObj: RobotObject = {
      mesh: group,
      data: {
        id,
        name: `Robot ${this.robots.size + 1}`,
        team,
        hp: 100,
        maxHp: 100,
        ammo: 50,
        speed: 5.0,
        mass: 20.0 // 默认机器人质量 20kg
      },
      selectionParticles: particles,
      velocity: new THREE.Vector3(),
      rotationVelocity: 0
    }

    // Add user data for raycasting
    group.userData = { isRobot: true, id: id }
    // Propagate to children
    group.traverse((child) => {
      child.userData = { isRobot: true, id: id }
    })

    this.robots.set(id, robotObj)
    return id
  }

  public removeRobot(id: string): void {
    const robot = this.robots.get(id)
    if (robot) {
      if (this.selectedRobotId === id) this.deselectRobot()
      if (this.drivingRobotId === id) this.exitDrivingMode()

      this.scene.remove(robot.mesh)
      this.robots.delete(id)
    }
  }

  public getRobot(id: string): RobotData | undefined {
    return this.robots.get(id)?.data
  }

  /**
   * 获取完整的机器人对象（包含网格和选择粒子）
   * 用于物理系统访问机器人的 mesh
   */
  public getRobotObject(id: string): { mesh: THREE.Group; data: RobotData } | undefined {
    const robot = this.robots.get(id)
    if (robot) {
      return { mesh: robot.mesh, data: robot.data }
    }
    return undefined
  }

  public selectRobot(mouseOrId: string | THREE.Vector2): RobotData | null {
    let id: string | null = null

    if (typeof mouseOrId === 'string') {
      id = mouseOrId
    } else {
      // Raycast
      const raycaster = new THREE.Raycaster()
      raycaster.setFromCamera(mouseOrId, this.camera)
      id = this.checkIntersection(raycaster)
    }

    if (id) {
      if (this.selectedRobotId !== id) {
        this.deselectRobot()
        this.selectedRobotId = id
        const robot = this.robots.get(id)
        if (robot) {
          ;(robot.selectionParticles.material as THREE.PointsMaterial).opacity = 1.0
        }
      }
      return this.robots.get(id)?.data || null
    }

    return null
  }

  public clearSelection(): void {
    this.deselectRobot()
  }

  /**
   * 获取当前选中的机器人数据
   */
  public getSelectedRobot(): RobotData | null {
    if (this.selectedRobotId) {
      return this.robots.get(this.selectedRobotId)?.data || null
    }
    return null
  }

  public deselectRobot(): void {
    if (this.selectedRobotId) {
      const robot = this.robots.get(this.selectedRobotId)
      if (robot) {
        ;(robot.selectionParticles.material as THREE.PointsMaterial).opacity = 0
      }
      this.selectedRobotId = null
    }
  }

  public updateRobot(id: string, data: Partial<RobotData>): void {
    const robot = this.robots.get(id)
    if (robot) {
      Object.assign(robot.data, data)
      // Update visuals if needed (e.g. team color)
      if (data.team) {
        // Chassis is the first child
        const chassis = robot.mesh.children[0] as THREE.Mesh
        if (chassis.material instanceof THREE.MeshStandardMaterial) {
          chassis.material.color.setHex(data.team === 'red' ? 0xff4444 : 0x4444ff)
        }
      }
    }
  }

  public enterDrivingMode(id: string): void {
    if (this.robots.has(id)) {
      this.drivingRobotId = id
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ;(this.controls as any).enabled = false // Disable orbit controls

      // 禁用 OrbitControls 的键盘监听
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ;(this.controls as any).enableKeys = false
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      if ((this.controls as any).domElement) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const ctrl = this.controls as any
        if (ctrl._onKeyDown) {
          ctrl.domElement.removeEventListener('keydown', ctrl._onKeyDown)
        }
      }

      // Initial camera setup
      const robot = this.robots.get(id)
      if (robot) {
        this.currentCameraYaw = robot.mesh.rotation.y
      }
      this.updateCameraForDriving()

      // **关键修复**：直接在 RobotManager 内部绑定全局键盘事件
      console.log('[RobotManager] 绑定全局键盘事件监听器')
      window.addEventListener('keydown', this.boundKeyDownHandler, true)
      window.addEventListener('keyup', this.boundKeyUpHandler, true)
      console.log('[RobotManager] 键盘事件监听器已绑定')

      // 绑定鼠标事件用于云台控制
      console.log('[RobotManager] 绑定鼠标事件监听器')
      window.addEventListener('mousemove', this.boundMouseMoveHandler, true)
      window.addEventListener('mousedown', this.boundMouseDownHandler, true)
      this.mouseControlEnabled = false
      this.gimbalYawAngle = 0
      this.gimbalPitchAngle = 0
      this.gimbalYawTarget = 0
      this.gimbalPitchTarget = 0
      this.chassisPID_integral = 0
      this.chassisPID_lastError = 0

      // 通知状态变化
      if (this.drivingStateCallback) {
        this.drivingStateCallback(id)
      }

      console.log('[RobotManager] 进入驾驶模式，已禁用 OrbitControls 键盘监听')
    }
  }

  public exitDrivingMode(): void {
    this.drivingRobotId = null

    // **关键修复**：移除全局键盘事件监听器
    console.log('[RobotManager] 移除全局键盘事件监听器')
    window.removeEventListener('keydown', this.boundKeyDownHandler, true)
    window.removeEventListener('keyup', this.boundKeyUpHandler, true)

    // 移除鼠标事件监听器
    console.log('[RobotManager] 移除鼠标事件监听器')
    window.removeEventListener('mousemove', this.boundMouseMoveHandler, true)
    window.removeEventListener('mousedown', this.boundMouseDownHandler, true)

    // 重置所有按键状态
    this.keys = { w: false, a: false, s: false, d: false, q: false, e: false, shift: false }
    this.mouseControlEnabled = false
    this.gimbalYawAngle = 0
    this.gimbalPitchAngle = 0
    this.gimbalYawTarget = 0
    this.gimbalPitchTarget = 0
    this.chassisPID_integral = 0
    this.chassisPID_lastError = 0

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ;(this.controls as any).enabled = true

    // Reset camera to a reasonable orbit position
    this.camera.position.set(0, 20, 20)
    this.camera.lookAt(0, 0, 0)
    this.controls.target.set(0, 0, 0)
    this.controls.update()

    // 通知状态变化
    if (this.drivingStateCallback) {
      this.drivingStateCallback(null)
    }
  }

  public setChassisFollowParams(params: {
    mode: 'speed' | 'angle' | 'off'
    kP: number
    kI: number
    kD: number
  }): void {
    this.chassisFollowMode = params.mode
    this.chassisPID_kP = params.kP
    this.chassisPID_kI = params.kI
    this.chassisPID_kD = params.kD
  }

  public setGimbalMouseDamping(damping: number): void {
    this.gimbalMouseDamping = damping
  }

  public setShowTrajectory(show: boolean): void {
    this.showTrajectory = show
    if (!show && this.trajectoryLine) {
      this.trajectoryLine.visible = false
    }
  }

  public setLaunchSpeed(speed: number): void {
    this.launchSpeed = speed
  }

  public setAmmoType(type: '42mm' | '17mm'): void {
    if (type === '42mm') {
      this.currentAmmoType = AMMO_42MM
      this.currentAmmoCollision = AMMO_42MM_COLLISION
    } else {
      this.currentAmmoType = AMMO_17MM
      this.currentAmmoCollision = AMMO_17MM_COLLISION
    }
  }

  public update(deltaTime: number = 0.016): void {
    // Animate selection particles
    if (this.selectedRobotId) {
      const robot = this.robots.get(this.selectedRobotId)
      if (robot) {
        const time = Date.now() * 0.003
        const scale = 1.0 + Math.sin(time) * 0.1
        // Pulse size
        const material = robot.selectionParticles.material as THREE.PointsMaterial
        material.size = 0.05 * scale
        // Pulse opacity
        material.opacity = 0.6 + Math.sin(time * 2) * 0.4
      }
    }

    // Handle driving
    if (this.drivingRobotId) {
      const robot = this.robots.get(this.drivingRobotId)
      if (robot) {
        // 更新云台姿态
        this.updateGimbalRotation(robot)

        // 更新轮子旋转动画
        this.updateWheelRotation(robot, deltaTime)

        // 如果启用物理驾驶模式，通过回调发送输入
        if (this.usePhysicsDriving && this.driveInputCallback) {
          // 计算输入值
          let forward = 0
          let strafe = 0
          let turn = 0
          
          if (this.keys.w) forward += 1
          if (this.keys.s) forward -= 1
          
          if (this.keys.a) strafe += 1 // A 左移
          if (this.keys.d) strafe -= 1 // D 右移
          
          if (this.keys.q) turn += 1 // Q 左转
          if (this.keys.e) turn -= 1 // E 右转

          this.driveInputCallback(this.drivingRobotId, {
            forward,
            strafe,
            turn,
            boost: this.keys.shift
          })
        } else {
          // 非物理模式：直接更新位置
          this.updateDrivingPhysics(robot, deltaTime)
        }
        this.updateCameraForDriving()

        // 更新弹道线
        if (this.showTrajectory) {
          this.updateTrajectory(robot)
        } else if (this.trajectoryLine) {
          this.trajectoryLine.visible = false
        }
      }
    }
  }

  /**
   * 更新弹道线 - 基于物理模拟的真实弹道预览
   * 模拟弹丸从枪口发射后的完整轨迹，包含：
   * - 重力加速度
   * - 空气阻力（基于弹丸类型）
   * - 地面碰撞与反弹（基于碰撞物理参数）
   */
  private updateTrajectory(robot: RobotObject): void {
    if (!this.trajectoryLine) return

    // 获取枪口位置和方向
    const gimbalYaw = robot.mesh.getObjectByName('gimbal_yaw')
    const gimbalPitch = gimbalYaw?.getObjectByName('gimbal_pitch')
    const gimbalRoll = gimbalPitch?.getObjectByName('gimbal_roll')
    const barrel = gimbalRoll?.getObjectByName('barrel')

    if (!barrel) return

    // 枪口位置（枪管末端）
    const muzzlePos = new THREE.Vector3(0, 0.175, 0)
    muzzlePos.applyMatrix4(barrel.matrixWorld)

    // 枪口方向（枪管指向）
    const direction = new THREE.Vector3(0, 1, 0)
    direction.applyQuaternion(barrel.getWorldQuaternion(new THREE.Quaternion()))
    direction.normalize()

    // 物理模拟参数
    const gravity = -9.81 // 重力加速度 m/s²（与 Ammo.js 保持一致）
    const timeStep = 0.016 // 模拟时间步长（约60fps）
    const maxTime = 10.0 // 最大模拟时间（秒）
    const maxBounces = 3 // 最大反弹次数
    const groundLevel = 0 // 地面高度

    // 从碰撞属性获取恢复系数和摩擦系数
    const restitution = this.currentAmmoCollision.restitution
    const dynamicFriction = this.currentAmmoCollision.dynamicFriction

    // 初始状态
    const position = muzzlePos.clone()
    const velocity = direction.clone().multiplyScalar(this.launchSpeed)

    // 轨迹点数组
    const points: THREE.Vector3[] = []
    points.push(position.clone())

    let time = 0
    let bounceCount = 0

    // 主物理模拟循环
    while (time < maxTime) {
      // 1. 计算空气阻力加速度
      const dragForce = calculateAerodynamicForce(velocity, this.currentAmmoType)
      const dragAccel = dragForce.clone().divideScalar(this.currentAmmoType.mass)

      // 2. 总加速度 = 重力 + 空气阻力
      const acceleration = new THREE.Vector3(0, gravity, 0).add(dragAccel)

      // 3. 更新速度（v = v0 + a*dt）
      velocity.add(acceleration.clone().multiplyScalar(timeStep))

      // 4. 更新位置（p = p0 + v*dt）
      const newPosition = position.clone().add(velocity.clone().multiplyScalar(timeStep))

      // 5. 地面碰撞检测
      if (newPosition.y <= groundLevel) {
        // 插值计算精确落点
        if (position.y > groundLevel) {
          const t = (position.y - groundLevel) / (position.y - newPosition.y)
          const hitPoint = position.clone().lerp(newPosition, t)
          hitPoint.y = groundLevel
          points.push(hitPoint.clone())

          // 检查是否继续反弹
          if (bounceCount >= maxBounces || velocity.length() < 1.0) {
            // 停止模拟：达到最大反弹次数或速度太低
            break
          }

          // 反弹：速度Y分量反转并应用恢复系数
          velocity.y = -velocity.y * restitution
          // 水平速度应用动摩擦系数衰减
          const frictionFactor = 1.0 - dynamicFriction
          velocity.x *= frictionFactor
          velocity.z *= frictionFactor

          // 从碰撞点继续
          position.copy(hitPoint)
          position.y = groundLevel + 0.001 // 微小偏移避免重复碰撞
          bounceCount++
          
          // 如果反弹后速度太小，停止
          if (velocity.length() < 0.5) {
            break
          }
        } else {
          // 已经在地面以下，停止
          break
        }
      } else {
        // 无碰撞，正常更新位置
        position.copy(newPosition)
        points.push(position.clone())
      }

      time += timeStep

      // 安全检查：防止无限循环
      if (points.length > 2000) {
        break
      }
    }

    // 更新轨迹线几何体
    this.trajectoryLine.geometry.setFromPoints(points)
    this.trajectoryLine.visible = true
  }

  private updateDrivingPhysics(robot: RobotObject, dt: number): void {
    const speed = this.keys.shift ? robot.data.speed * 2 : robot.data.speed
    const rotateSpeed = 2.0

    // Rotation - 只有在底盘跟随关闭时才允许手动旋转
    if (this.chassisFollowMode === 'off') {
      if (this.keys.q) {
        robot.mesh.rotation.y += rotateSpeed * dt
      }
      if (this.keys.e) {
        robot.mesh.rotation.y -= rotateSpeed * dt
      }
    }

    // Movement
    // Forward is -Z in local space
    const forward = new THREE.Vector3(0, 0, -1).applyAxisAngle(
      new THREE.Vector3(0, 1, 0),
      robot.mesh.rotation.y
    )
    
    // Right is +X in local space
    const right = new THREE.Vector3(1, 0, 0).applyAxisAngle(
      new THREE.Vector3(0, 1, 0),
      robot.mesh.rotation.y
    )

    if (this.keys.w) {
      robot.mesh.position.add(forward.multiplyScalar(speed * dt))
    }
    if (this.keys.s) {
      robot.mesh.position.add(forward.multiplyScalar(-speed * dt))
    }
    if (this.keys.a) {
      robot.mesh.position.add(right.multiplyScalar(-speed * dt)) // Left
    }
    if (this.keys.d) {
      robot.mesh.position.add(right.multiplyScalar(speed * dt)) // Right
    }
  }

  // 相机模式: 'first' = 第一人称, 'third' = 第三人称
  private cameraMode: 'first' | 'third' = 'third'

  public setCameraMode(mode: 'first' | 'third'): void {
    this.cameraMode = mode
  }

  public getCameraMode(): 'first' | 'third' {
    return this.cameraMode
  }

  /**
   * 更新云台旋转（根据鼠标输入）
   */
  private updateGimbalRotation(robot: RobotObject): void {
    const gimbalYaw = robot.mesh.getObjectByName('gimbal_yaw') as THREE.Group | undefined
    const gimbalPitch = gimbalYaw?.getObjectByName('gimbal_pitch') as THREE.Group | undefined

    if (gimbalYaw && gimbalPitch) {
      // 首先应用阻尼平滑跟随目标角度（统一在这里处理，避免重复更新）
      const damping = 1.0 - this.gimbalMouseDamping
      this.gimbalYawAngle += (this.gimbalYawTarget - this.gimbalYawAngle) * damping
      this.gimbalPitchAngle += (this.gimbalPitchTarget - this.gimbalPitchAngle) * damping
      
      // 底盘跟随云台（PID控制）- 在应用云台旋转之前处理
      if (this.chassisFollowMode === 'angle') {
        // 角度跟随模式：让底盘朝向始终对准云台朝向
        // 目标：底盘旋转 = 云台旋转，即 gimbalYawAngle 应该趋向于 0
        
        // 误差 = 云台相对于底盘的偏转角度
        let error = this.gimbalYawAngle
        while (error > Math.PI) error -= 2 * Math.PI
        while (error < -Math.PI) error += 2 * Math.PI

        // 简化PID：只用比例控制，避免积分和微分项造成震荡
        const output = this.chassisPID_kP * error
        
        // 底盘跟随云台旋转
        robot.mesh.rotation.y += output
        // 同时减少云台角度和目标角度（保持世界朝向不变，避免阻尼抵消）
        this.gimbalYawAngle -= output
        this.gimbalYawTarget -= output
        
      } else if (this.chassisFollowMode === 'speed') {
        // 速度跟随模式
        let error = this.gimbalYawAngle
        while (error > Math.PI) error -= 2 * Math.PI
        while (error < -Math.PI) error += 2 * Math.PI
        
        const output = error * this.chassisPID_kP * 0.5  // 速度模式用更小的系数
        robot.mesh.rotation.y += output
        this.gimbalYawAngle -= output
        this.gimbalYawTarget -= output
      }
      
      // 应用Yaw旋转（绕Y轴）
      gimbalYaw.rotation.y = this.gimbalYawAngle

      // 应用Pitch旋转（绕X轴）
      gimbalPitch.rotation.x = this.gimbalPitchAngle
      // chassisFollowMode === 'off' 时不执行任何跟随
    }
  }

  /**
   * 更新轮子旋转动画（根据车辆速度）
   */
  private updateWheelRotation(robot: RobotObject, deltaTime: number): void {
    // 计算车辆移动速度
    let forward = 0
    if (this.keys.w) forward += 1
    if (this.keys.s) forward -= 1

    const speed = this.keys.shift ? robot.data.speed * 2 : robot.data.speed
    const actualSpeed = speed * forward

    // 轮子旋转速度 = 车辆速度 / 轮半径
    const wheelRadius = 0.1
    const rotationSpeed = (actualSpeed / wheelRadius) * deltaTime

    // 更新所有轮子的旋转
    const wheelNames = ['wheel_fl', 'wheel_fr', 'wheel_bl', 'wheel_br']
    wheelNames.forEach((name) => {
      const wheelGroup = robot.mesh.getObjectByName(name) as THREE.Group | undefined
      const rotatingPart = wheelGroup?.getObjectByName('rotating_part') as THREE.Group | undefined

      if (rotatingPart) {
        // 绕X轴旋转（因为轮子已经旋转了90度）
        rotatingPart.rotation.x += rotationSpeed
      }
    })
  }

  private updateCameraForDriving(): void {
    if (!this.drivingRobotId) return
    const robot = this.robots.get(this.drivingRobotId)
    if (!robot) return

    // 获取云台和枪管
    const gimbalYaw = robot.mesh.getObjectByName('gimbal_yaw')
    const gimbalPitch = gimbalYaw?.getObjectByName('gimbal_pitch')
    const gimbalRoll = gimbalPitch?.getObjectByName('gimbal_roll')
    const barrel = gimbalRoll?.getObjectByName('barrel')
    const sightMarker = gimbalRoll?.getObjectByName('sight_marker')

    if (!barrel || !sightMarker) {
      console.warn('未找到云台或枪管')
      return
    }

    // 获取准星（枪管上方）的世界位置
    const sightWorldPos = new THREE.Vector3()
    sightMarker.getWorldPosition(sightWorldPos)

    // 计算枪口朝向（枪管绕X轴旋转了90度，所以局部+Y方向是枪口方向）
    const barrelDirection = new THREE.Vector3(0, 1, 0)
    const barrelQuaternion = new THREE.Quaternion()
    barrel.getWorldQuaternion(barrelQuaternion)
    barrelDirection.applyQuaternion(barrelQuaternion)

    if (this.cameraMode === 'first') {
      // ========== 第一人称：从准星位置（枪管上方）看出去 ==========
      // 目标：确保能看到枪管。
      // 策略：将相机放置在云台中心后上方，而不是枪口位置。
      
      // 获取云台Pitch轴的世界位置作为基准点
      const pivotPos = new THREE.Vector3()
      if (gimbalPitch) {
        gimbalPitch.getWorldPosition(pivotPos)
      } else {
        pivotPos.copy(sightWorldPos)
      }

      // 计算相机偏移：相对于枪口方向
      // 后退 0.3m，向上 0.15m
      const backOffset = barrelDirection.clone().multiplyScalar(-0.3)
      const upOffset = new THREE.Vector3(0, 1, 0).applyQuaternion(barrelQuaternion).multiplyScalar(0.15)
      
      const targetPos = pivotPos.clone().add(backOffset).add(upOffset)

      this.camera.position.lerp(targetPos, 0.5) // 快速跟随

      // 直接使用鼠标控制的角度设置相机旋转（避免从模型读取造成循环）
      this.camera.rotation.order = 'YXZ'
      this.camera.rotation.y = robot.mesh.rotation.y + this.gimbalYawAngle
      this.camera.rotation.x = this.gimbalPitchAngle
    } else {
      // ========== 第三人称：跟随底盘 (TPS 风格) ==========
      // 重构逻辑：相机跟随底盘方向，但允许鼠标控制云台
      
      // 1. 确定旋转中心 (Pivot Point)
      // 使用云台位置作为旋转中心，稍微抬高一点
      const pivotPos = robot.mesh.position.clone().add(new THREE.Vector3(0, 0.5, 0))
      
      // 2. 计算目标偏航角 (Yaw) - 参考底盘方向
      const targetYaw = robot.mesh.rotation.y
      
      // 平滑插值 Yaw
      let diff = targetYaw - this.currentCameraYaw
      while (diff > Math.PI) diff -= 2 * Math.PI
      while (diff < -Math.PI) diff += 2 * Math.PI
      this.currentCameraYaw += diff * 0.1 // 降低跟随速度，使其更平滑
      
      // 3. 计算相机位置 (Spherical Coordinates)
      const distance = 3.0 // 相机距离
      const heightOffset = 1.2 // 额外的垂直偏移
      
      // 计算相机相对于 Pivot 的偏移向量 (始终在底盘后方)
      const offset = new THREE.Vector3(0, 0, distance)
      
      // 应用 Yaw (绕 Y 轴) - 跟随底盘
      offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.currentCameraYaw)
      
      // 最终相机位置 = Pivot + Offset
      const camPos = pivotPos.clone().add(offset).add(new THREE.Vector3(0, heightOffset, 0))
      
      // 防止相机穿地
      if (camPos.y < 0.2) camPos.y = 0.2
      
      this.camera.position.lerp(camPos, 0.2)
      
      // 4. 相机看向：始终看向机器人前方远处 (底盘前方)
      // 计算视线方向
      const viewDir = new THREE.Vector3(0, 0, -1)
      viewDir.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.currentCameraYaw)
      
      const lookTarget = this.camera.position.clone().add(viewDir.multiplyScalar(100))
      this.camera.lookAt(lookTarget)
    }
  }

  // C键回中视角（第三人称重置到正后方）
  private resetCameraToCenter(): void {
    if (!this.drivingRobotId) return
    const robot = this.robots.get(this.drivingRobotId)
    if (!robot) return

    if (this.cameraMode === 'third') {
      // 强制相机回到机器人正后方
      const robotForward = new THREE.Vector3(0, 0, 1)
      robotForward.applyAxisAngle(new THREE.Vector3(0, 1, 0), robot.mesh.rotation.y)

      const backwardOffset = robotForward.clone().multiplyScalar(-2.5)
      const upwardOffset = new THREE.Vector3(0, 1.2, 0)
      const targetPos = robot.mesh.position.clone().add(backwardOffset).add(upwardOffset)

      // 立即设置位置（不使用lerp）
      this.camera.position.copy(targetPos)

      const lookAtTarget = robot.mesh.position.clone().add(new THREE.Vector3(0, 0.3, 0))
      this.camera.lookAt(lookAtTarget)

      console.log('[RobotManager] 相机已回中')
    }
  }
  public checkIntersection(raycaster: THREE.Raycaster): string | null {
    const meshes: THREE.Object3D[] = []
    this.robots.forEach((r) => meshes.push(r.mesh))

    const intersects = raycaster.intersectObjects(meshes, true)
    if (intersects.length > 0) {
      // Find the root object with userData.id
      let obj = intersects[0].object
      while (obj && !obj.userData.id && obj.parent) {
        obj = obj.parent
      }
      return obj.userData.id || null
    }
    return null
  }
}

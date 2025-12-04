/**
 * Ammo.js 物理引擎封装
 * 提供高拟真度的车辆物理和弹道动力学模拟
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
import * as THREE from 'three'
import {
  calculateAerodynamicForce,
  ProjectileProperties,
  ProjectileCollisionProperties,
  AMMO_42MM,
  AMMO_42MM_COLLISION
} from './aerodynamic'

// 全局 Ammo 类型声明
declare global {
  interface Window {
    Ammo: any
  }
  const Ammo: any
}

export interface PhysicsObject {
  mesh: THREE.Mesh | THREE.Group
  body: any
  vehicle?: any
  vehicleTuning?: any
  robotId?: string
}

// 动态加载 Ammo.js 脚本
function loadAmmoScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    // 检查是否已经加载
    if (typeof window.Ammo !== 'undefined') {
      resolve()
      return
    }

    const script = document.createElement('script')
    // 使用 app:// 协议访问 resources 目录中的文件
    script.src = 'app://ammo.wasm.js'
    script.async = true
    script.onload = () => {
      console.log('[Ammo.js] 脚本加载完成')
      resolve()
    }
    script.onerror = (error) => {
      console.error('[Ammo.js] 脚本加载失败:', error)
      reject(new Error('无法加载 Ammo.js 脚本'))
    }
    document.head.appendChild(script)
  })
}

export class AmmoPhysicsWorld {
  private physicsWorld: any = null
  private collisionConfig: any = null
  private dispatcher: any = null
  private broadphase: any = null
  private solver: any = null

  private transform: any = null
  // @ts-expect-error - 暂未使用，预留用于物理计算优化
  private tempVec3: any = null

  private objects: PhysicsObject[] = []
  private projectiles: {
    body: any
    mesh: THREE.Mesh
    creationTime: number
    properties: ProjectileProperties
  }[] = []

  private AmmoLib: any = null

  async init(): Promise<void> {
    try {
      // 先加载 Ammo.js 脚本
      await loadAmmoScript()

      // 等待全局 Ammo 对象初始化
      if (typeof window.Ammo === 'function') {
        this.AmmoLib = await window.Ammo()
      } else {
        throw new Error('Ammo 函数未找到')
      }

      if (!this.AmmoLib) {
        throw new Error('Ammo.js 模块加载失败')
      }

      // 创建碰撞配置
      this.collisionConfig = new this.AmmoLib.btDefaultCollisionConfiguration()
      this.dispatcher = new this.AmmoLib.btCollisionDispatcher(this.collisionConfig)
      this.broadphase = new this.AmmoLib.btDbvtBroadphase()
      this.solver = new this.AmmoLib.btSequentialImpulseConstraintSolver()

      // 创建物理世界
      this.physicsWorld = new this.AmmoLib.btDiscreteDynamicsWorld(
        this.dispatcher,
        this.broadphase,
        this.solver,
        this.collisionConfig
      )

      // 设置重力
      this.physicsWorld.setGravity(new this.AmmoLib.btVector3(0, -9.81, 0))

      // 创建辅助对象
      this.transform = new this.AmmoLib.btTransform()
      this.tempVec3 = new this.AmmoLib.btVector3(0, 0, 0)

      console.log('[Ammo.js] 物理世界初始化成功')
    } catch (error) {
      console.error('[Ammo.js] 初始化失败:', error)
      throw error
    }
  }

  update(deltaTime: number = 1 / 60): void {
    if (!this.physicsWorld) return

    this.physicsWorld.stepSimulation(deltaTime, 10)

    // 应用空气动力学阻力到抛射物
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i]
      
      // 获取当前速度
      const velocity = proj.body.getLinearVelocity()
      const v = new THREE.Vector3(velocity.x(), velocity.y(), velocity.z())
      
      // 计算阻力（使用保存的弹丸属性）
      const dragForce = calculateAerodynamicForce(v, proj.properties)
      
      // 应用阻力 (中心力)
      const ammoForce = new this.AmmoLib.btVector3(dragForce.x, dragForce.y, dragForce.z)
      proj.body.applyCentralForce(ammoForce)

      // 清理过期的抛射物 (例如 10 秒后)
      if (Date.now() - proj.creationTime > 10000) {
        // 从物理世界移除
        this.physicsWorld.removeRigidBody(proj.body)
        // 从场景移除
        if (proj.mesh.parent) {
          proj.mesh.parent.remove(proj.mesh)
        }
        // 从数组移除
        this.projectiles.splice(i, 1)
        
        // 从 objects 数组移除
        const objIndex = this.objects.findIndex(o => o.mesh === proj.mesh)
        if (objIndex !== -1) {
          this.objects.splice(objIndex, 1)
        }
      }
    }

    // 同步所有物理对象到 Three.js
    for (const obj of this.objects) {
      const motionState = obj.body.getMotionState()

      if (motionState && this.transform) {
        motionState.getWorldTransform(this.transform)
        const origin = this.transform.getOrigin()
        const rotation = this.transform.getRotation()

        // 如果是车辆，需要根据重心偏移调整网格位置
        // 因为我们在 createVehicle 中将碰撞体向上移动了 0.1m
        // 所以网格也需要相对于刚体原点向上移动 0.1m
        if (obj.vehicle) {
          const bodyPos = new THREE.Vector3(origin.x(), origin.y(), origin.z())
          const bodyQuat = new THREE.Quaternion(rotation.x(), rotation.y(), rotation.z(), rotation.w())
          
          // 计算偏移后的位置: BodyPos + Rotation * Offset
          const offset = new THREE.Vector3(0, 0.1, 0)
          offset.applyQuaternion(bodyQuat)
          const meshPos = bodyPos.add(offset)
          
          obj.mesh.position.copy(meshPos)
          obj.mesh.quaternion.copy(bodyQuat)
        } else {
          // 普通物体直接同步
          obj.mesh.position.set(origin.x(), origin.y(), origin.z())
          obj.mesh.quaternion.set(rotation.x(), rotation.y(), rotation.z(), rotation.w())
        }
      }
    }
  }

  /**
   * 创建地面碰撞体
   */
  createGround(size: number = 100): any {
    if (!this.AmmoLib || !this.physicsWorld) return null

    const shape = new this.AmmoLib.btBoxShape(new this.AmmoLib.btVector3(size / 2, 0.1, size / 2))
    const transform = new this.AmmoLib.btTransform()
    transform.setIdentity()
    transform.setOrigin(new this.AmmoLib.btVector3(0, -0.1, 0))

    const mass = 0 // 静态物体
    const localInertia = new this.AmmoLib.btVector3(0, 0, 0)
    const motionState = new this.AmmoLib.btDefaultMotionState(transform)
    const rbInfo = new this.AmmoLib.btRigidBodyConstructionInfo(
      mass,
      motionState,
      shape,
      localInertia
    )

    // 设置摩擦力和弹性（场馆地胶摩擦系数约1.0-1.2）
    rbInfo.set_m_friction(1.1)
    rbInfo.set_m_restitution(0.1)

    const body = new this.AmmoLib.btRigidBody(rbInfo)
    this.physicsWorld.addRigidBody(body)

    console.log('[Ammo.js] 地面碰撞体已创建')
    return body
  }

  /**
   * 创建围墙碰撞体
   */
  createWall(
    start: THREE.Vector3,
    end: THREE.Vector3,
    height: number,
    thickness: number = 0.5
  ): any {
    if (!this.AmmoLib || !this.physicsWorld) return null

    const dx = end.x - start.x
    const dz = end.z - start.z
    const length = Math.sqrt(dx * dx + dz * dz)
    const angle = Math.atan2(dz, dx)

    const centerX = (start.x + end.x) / 2
    const centerZ = (start.z + end.z) / 2
    const centerY = height / 2

    // 创建盒子形状
    const shape = new this.AmmoLib.btBoxShape(
      new this.AmmoLib.btVector3(length / 2, height / 2, thickness / 2)
    )

    const transform = new this.AmmoLib.btTransform()
    transform.setIdentity()
    transform.setOrigin(new this.AmmoLib.btVector3(centerX, centerY, centerZ))

    // 设置旋转
    const quat = new this.AmmoLib.btQuaternion(0, 0, 0, 1)
    quat.setEulerZYX(0, -angle, 0)
    transform.setRotation(quat)

    const mass = 0 // 静态物体
    const localInertia = new this.AmmoLib.btVector3(0, 0, 0)
    const motionState = new this.AmmoLib.btDefaultMotionState(transform)
    const rbInfo = new this.AmmoLib.btRigidBodyConstructionInfo(
      mass,
      motionState,
      shape,
      localInertia
    )

    rbInfo.set_m_friction(0.5)
    rbInfo.set_m_restitution(0.3)

    const body = new this.AmmoLib.btRigidBody(rbInfo)
    this.physicsWorld.addRigidBody(body)

    return body
  }

  /**
   * 创建四轮车辆（机器人）
   */
  createVehicle(
    mesh: THREE.Group,
    position: THREE.Vector3,
    mass: number = 15.0,
    robotId?: string,
    params?: {
      suspensionStiffness?: number
      suspensionDamping?: number
      suspensionCompression?: number
      suspensionRestLength?: number
      wheelRadius?: number
      wheelFriction?: number
      rollInfluence?: number
      linearDamping?: number
      angularDamping?: number
    }
  ): PhysicsObject | null {
    if (!this.AmmoLib || !this.physicsWorld) return null

    // 使用传入的参数或默认值
    const suspensionStiffness = params?.suspensionStiffness ?? 20.0
    const suspensionDamping = params?.suspensionDamping ?? 2.3
    const suspensionCompression = params?.suspensionCompression ?? 4.4
    const suspensionRestLength = params?.suspensionRestLength ?? 0.1
    const wheelRadius = params?.wheelRadius ?? 0.06
    const frictionSlip = params?.wheelFriction ?? 1000.0 // 降低摩擦以允许麦克纳姆轮滑动
    const rollInfluence = params?.rollInfluence ?? 0.1
    const linearDamping = params?.linearDamping ?? 0.6
    const angularDamping = params?.angularDamping ?? 0.8

    // 底盘尺寸（匹配视觉模型：450mm×600mm×150mm）
    const chassisWidth = 0.45 // 宽度 450mm
    const chassisHeight = 0.15 // 高度 150mm
    const chassisLength = 0.6 // 长度 600mm

    // 创建底盘形状
    const chassisShape = new this.AmmoLib.btBoxShape(
      new this.AmmoLib.btVector3(chassisWidth / 2, chassisHeight / 2, chassisLength / 2)
    )

    // 使用复合形状来调整重心 (Center of Mass)
    // 将碰撞体向上移动，从而使重心相对向下移动
    const compound = new this.AmmoLib.btCompoundShape()
    const localTrans = new this.AmmoLib.btTransform()
    localTrans.setIdentity()
    // 将碰撞体向上移动 0.1m，意味着重心相对向下移动 0.1m
    // 这样可以显著增加车辆稳定性，减少翻车和点头
    localTrans.setOrigin(new this.AmmoLib.btVector3(0, 0.1, 0))
    compound.addChildShape(localTrans, chassisShape)

    const transform = new this.AmmoLib.btTransform()
    transform.setIdentity()
    transform.setOrigin(new this.AmmoLib.btVector3(position.x, position.y + 0.375, position.z))

    // 创建刚体
    const localInertia = new this.AmmoLib.btVector3(0, 0, 0)
    // 使用复合形状计算惯性
    compound.calculateLocalInertia(mass, localInertia)

    const motionState = new this.AmmoLib.btDefaultMotionState(transform)
    const rbInfo = new this.AmmoLib.btRigidBodyConstructionInfo(
      mass,
      motionState,
      compound, // 使用复合形状
      localInertia
    )

    const body = new this.AmmoLib.btRigidBody(rbInfo)

    // 设置阻尼
    body.setDamping(linearDamping, angularDamping)

    // 设置激活状态
    body.setActivationState(4) // DISABLE_DEACTIVATION

    // 启用 CCD (连续碰撞检测) 防止高速穿透
    // 阈值：当运动超过此值时进行 CCD 检测 (0.05m = 5cm)
    body.setCcdMotionThreshold(0.05)
    // 扫掠球半径：通常设为物体最小尺寸的一半 (底盘高度 0.15m -> 半径 0.075m)
    body.setCcdSweptSphereRadius(0.075)

    this.physicsWorld.addRigidBody(body)

    // 创建车辆
    const tuning = new this.AmmoLib.btVehicleTuning()
    const raycaster = new this.AmmoLib.btDefaultVehicleRaycaster(this.physicsWorld)
    const vehicle = new this.AmmoLib.btRaycastVehicle(tuning, body, raycaster)
    vehicle.setCoordinateSystem(0, 1, 2) // rightIndex, upIndex, forwardIndex

    this.physicsWorld.addAction(vehicle)

    // 车轮参数
    const wheelHalfTrack = chassisWidth / 2
    const wheelAxisHeight = -chassisHeight / 2 + wheelRadius
    // 修正：视觉模型 Front 是 -Z，所以前轮 Z 坐标应该是负的
    const wheelAxisPositionsFront = -(chassisLength / 2 - wheelRadius)
    const wheelAxisPositionsBack = (chassisLength / 2 - wheelRadius)

    const wheelDirectionCS0 = new this.AmmoLib.btVector3(0, -1, 0)
    const wheelAxleCS = new this.AmmoLib.btVector3(-1, 0, 0)

    // 添加四个车轮
    const wheelPositions = [
      new this.AmmoLib.btVector3(wheelHalfTrack, wheelAxisHeight, wheelAxisPositionsFront), // 前左 (Front Left)
      new this.AmmoLib.btVector3(-wheelHalfTrack, wheelAxisHeight, wheelAxisPositionsFront), // 前右 (Front Right)
      new this.AmmoLib.btVector3(wheelHalfTrack, wheelAxisHeight, wheelAxisPositionsBack), // 后左 (Back Left)
      new this.AmmoLib.btVector3(-wheelHalfTrack, wheelAxisHeight, wheelAxisPositionsBack) // 后右 (Back Right)
    ]

    for (let i = 0; i < wheelPositions.length; i++) {
      const isFrontWheel = i < 2

      vehicle.addWheel(
        wheelPositions[i],
        wheelDirectionCS0,
        wheelAxleCS,
        suspensionRestLength,
        wheelRadius,
        tuning,
        isFrontWheel
      )
    }

    // 配置车轮
    for (let i = 0; i < vehicle.getNumWheels(); i++) {
      const wheel = vehicle.getWheelInfo(i)
      wheel.set_m_suspensionStiffness(suspensionStiffness)
      wheel.set_m_wheelsDampingRelaxation(suspensionDamping)
      wheel.set_m_wheelsDampingCompression(suspensionCompression)
      wheel.set_m_frictionSlip(frictionSlip)
      wheel.set_m_rollInfluence(rollInfluence)
    }

    const physicsObj: PhysicsObject = {
      mesh,
      body,
      vehicle,
      vehicleTuning: tuning,
      robotId
    }

    this.objects.push(physicsObj)

    console.log(`[Ammo.js] 车辆创建成功，ID: ${robotId || 'unknown'}`)
    return physicsObj
  }

  /**
   * 创建地形网格碰撞体（用于高程图）
   */
  createTerrainMesh(vertices: Float32Array, indices: Uint32Array): any {
    if (!this.AmmoLib || !this.physicsWorld) return null

    // 创建三角网格数据结构
    const triangleMesh = new this.AmmoLib.btTriangleMesh(true, false)

    // 添加所有三角形
    for (let i = 0; i < indices.length; i += 3) {
      const i1 = indices[i] * 3
      const i2 = indices[i + 1] * 3
      const i3 = indices[i + 2] * 3

      const v1 = new this.AmmoLib.btVector3(vertices[i1], vertices[i1 + 1], vertices[i1 + 2])
      const v2 = new this.AmmoLib.btVector3(vertices[i2], vertices[i2 + 1], vertices[i2 + 2])
      const v3 = new this.AmmoLib.btVector3(vertices[i3], vertices[i3 + 1], vertices[i3 + 2])

      triangleMesh.addTriangle(v1, v2, v3, true)
    }

    // 创建 BVH 三角网格形状（优化的碰撞检测）
    const shape = new this.AmmoLib.btBvhTriangleMeshShape(triangleMesh, true, true)

    const transform = new this.AmmoLib.btTransform()
    transform.setIdentity()
    transform.setOrigin(new this.AmmoLib.btVector3(0, 0, 0))

    const mass = 0 // 静态物体
    const localInertia = new this.AmmoLib.btVector3(0, 0, 0)
    const motionState = new this.AmmoLib.btDefaultMotionState(transform)
    const rbInfo = new this.AmmoLib.btRigidBodyConstructionInfo(
      mass,
      motionState,
      shape,
      localInertia
    )

    rbInfo.set_m_friction(0.7)
    rbInfo.set_m_restitution(0.1)

    const body = new this.AmmoLib.btRigidBody(rbInfo)
    this.physicsWorld.addRigidBody(body)

    console.log(
      `[Ammo.js] 地形网格创建成功，顶点数: ${vertices.length / 3}, 三角形数: ${indices.length / 3}`
    )
    return body
  }

  /**
   * 创建球体物理对象
   */
  createBall(
    mesh: THREE.Mesh,
    position: THREE.Vector3,
    radius: number,
    mass: number = 1.0,
    initialVelocity?: THREE.Vector3
  ): PhysicsObject | null {
    if (!this.AmmoLib || !this.physicsWorld) return null

    // 创建球体形状
    const shape = new this.AmmoLib.btSphereShape(radius)

    const transform = new this.AmmoLib.btTransform()
    transform.setIdentity()
    transform.setOrigin(new this.AmmoLib.btVector3(position.x, position.y, position.z))

    // 计算惯性
    const localInertia = new this.AmmoLib.btVector3(0, 0, 0)
    shape.calculateLocalInertia(mass, localInertia)

    const motionState = new this.AmmoLib.btDefaultMotionState(transform)
    const rbInfo = new this.AmmoLib.btRigidBodyConstructionInfo(
      mass,
      motionState,
      shape,
      localInertia
    )

    // 设置物理属性
    rbInfo.set_m_friction(0.5)
    rbInfo.set_m_restitution(0.7) // 弹性

    const body = new this.AmmoLib.btRigidBody(rbInfo)

    // 设置阻尼
    body.setDamping(0.5, 0.8)

    // 设置激活状态
    body.setActivationState(4) // DISABLE_DEACTIVATION

    // 如果有初始速度，应用它
    if (initialVelocity) {
      const vel = new this.AmmoLib.btVector3(
        initialVelocity.x,
        initialVelocity.y,
        initialVelocity.z
      )
      body.setLinearVelocity(vel)
    }

    this.physicsWorld.addRigidBody(body)

    const physicsObj: PhysicsObject = {
      mesh,
      body
    }

    this.objects.push(physicsObj)

    console.log(`[Ammo.js] 球体创建成功，半径: ${radius}, 质量: ${mass}kg`)
    return physicsObj
  }

  /**
   * 发射弹丸
   * @param position 发射位置
   * @param velocity 初始速度向量
   * @param scene Three.js 场景
   * @param properties 弹丸物理属性
   * @param collisionProps 弹丸碰撞属性（可选）
   */
  shootProjectile(
    position: THREE.Vector3,
    velocity: THREE.Vector3,
    scene: THREE.Scene,
    properties: ProjectileProperties = AMMO_42MM,
    collisionProps: ProjectileCollisionProperties = AMMO_42MM_COLLISION
  ): void {
    if (!this.AmmoLib || !this.physicsWorld) return

    const radius = properties.radius
    const mass = properties.mass

    // Three.js Mesh
    const geometry = new THREE.SphereGeometry(radius, 32, 32)
    const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.copy(position)
    mesh.castShadow = true
    scene.add(mesh)

    // Ammo.js Body
    const shape = new this.AmmoLib.btSphereShape(radius)
    const transform = new this.AmmoLib.btTransform()
    transform.setIdentity()
    transform.setOrigin(new this.AmmoLib.btVector3(position.x, position.y, position.z))

    const localInertia = new this.AmmoLib.btVector3(0, 0, 0)
    shape.calculateLocalInertia(mass, localInertia)

    const motionState = new this.AmmoLib.btDefaultMotionState(transform)
    const rbInfo = new this.AmmoLib.btRigidBodyConstructionInfo(
      mass,
      motionState,
      shape,
      localInertia
    )

    const body = new this.AmmoLib.btRigidBody(rbInfo)

    // 应用碰撞物理属性
    body.setRestitution(collisionProps.restitution)
    body.setFriction(collisionProps.dynamicFriction)
    body.setRollingFriction(collisionProps.rollingFriction)

    // 设置初始速度
    body.setLinearVelocity(new this.AmmoLib.btVector3(velocity.x, velocity.y, velocity.z))
    
    // 启用 CCD (连续碰撞检测) 防止高速穿透
    body.setCcdMotionThreshold(radius)
    body.setCcdSweptSphereRadius(radius * 0.5)

    this.physicsWorld.addRigidBody(body)

    // 保存弹丸属性用于空气阻力计算
    const projectile = { body, mesh, creationTime: Date.now(), properties }
    this.projectiles.push(projectile)
    
    // 添加到 objects 以便 update 中同步位置
    this.objects.push({ mesh, body })
  }

  /**
   * 控制车辆驾驶
   */
  driveVehicle(
    physicsObj: PhysicsObject,
    input: { forward: number; strafe: number; turn: number; boost: boolean },
    params: {
      motorPower?: number // 电机功率 (W)
      motorTorque?: number // 电机扭矩 (Nm)
      powerPercent?: number // 功率百分比
      turnSensitivity?: number // 转向灵敏度
      vehicleMass?: number // 车辆质量 (kg)
      linearDamping?: number // 线性阻尼
      angularDamping?: number // 角阻尼
    } = {}
  ): void {
    if (!physicsObj.vehicle || !physicsObj.body) return

    const vehicle = physicsObj.vehicle
    const body = physicsObj.body

    // 确保刚体处于激活状态
    body.activate(true)

    // 使用真实物理计算
    const motorPower = params.motorPower ?? 120 // W
    const motorTorque = params.motorTorque ?? 0.5 // Nm
    const powerPercent = params.powerPercent ?? 50
    const turnSensitivity = params.turnSensitivity ?? 50
    const vehicleMass = params.vehicleMass ?? 15.0 // kg
    const linearDamping = params.linearDamping ?? 0.6
    const angularDamping = params.angularDamping ?? 0.8

    // 计算最大引擎力
    const baseTorqueForce = motorTorque * 200
    const powerBasedForce = motorPower * 2
    const massAdjustment = Math.sqrt(vehicleMass / 15.0)

    const maxEngineForce =
      (baseTorqueForce + powerBasedForce) * (powerPercent / 100) * massAdjustment

    // 加速时应用 1.5 倍力
    const actualForce = maxEngineForce * (input.boost ? 1.5 : 1.0)

    // 麦克纳姆轮全向移动逻辑
    // 我们直接对刚体应用力和扭矩，而不是使用 RaycastVehicle 的引擎力
    // 这样可以实现平滑的横移 (Strafe)

    // 1. 获取当前朝向
    const transform = body.getWorldTransform()
    const rotation = transform.getRotation()
    // Ammo quaternion (x, y, z, w)
    const quat = new THREE.Quaternion(rotation.x(), rotation.y(), rotation.z(), rotation.w())

    // 2. 计算世界坐标系下的力向量
    // 本地坐标系：Forward = -Z, Right = +X (根据之前的分析)
    // 注意：RobotManager 中 Forward 是 (0,0,1) 且 Front 是 -Z，所以 W 键对应 input.forward = 1
    // 如果 input.forward = 1，我们希望向 -Z 移动 (Visual Front)
    // 所以 Local Force Z = -input.forward
    
    // Strafe: input.strafe = 1 (Left/A). 我们希望向 -X 移动 (Visual Left)
    // 所以 Local Force X = -input.strafe
    // Wait, RobotManager: A -> strafe += 1. D -> strafe -= 1.
    // So A is +1. D is -1.
    // If A (Left) is pressed, strafe is +1. We want to move Left (-X).
    // So Force X = -strafe.
    
    const localForce = new THREE.Vector3(
      -input.strafe * actualForce, // X: Left/Right
      0,
      -input.forward * actualForce // Z: Forward/Back
    )

    // 转换到世界坐标系
    const worldForce = localForce.applyQuaternion(quat)

    // 应用中心力 (Ammo vector)
    const ammoForce = new this.AmmoLib.btVector3(worldForce.x, worldForce.y, worldForce.z)
    body.applyCentralForce(ammoForce)

    // 3. 应用转向扭矩
    // Turn: input.turn = 1 (Left/Q). We want +Y rotation.
    const torqueMagnitude = (turnSensitivity / 100) * actualForce * 0.5 // 调整扭矩系数
    const torqueY = input.turn * torqueMagnitude
    
    const ammoTorque = new this.AmmoLib.btVector3(0, torqueY, 0)
    body.applyTorque(ammoTorque)

    // 4. 更新车轮制动 (防止滑动太远，模拟电机阻力)
    // 如果没有输入，应用刹车
    const isMoving = input.forward !== 0 || input.strafe !== 0 || input.turn !== 0
    
    if (isMoving) {
      // 运动中：使用正常阻尼
      body.setDamping(linearDamping, angularDamping)
      
      // 释放刹车
      for (let i = 0; i < vehicle.getNumWheels(); i++) {
        vehicle.setBrake(0, i)
        vehicle.applyEngineForce(0, i)
      }
    } else {
      // 停止中：使用高阻尼模拟刹车（避免点头）
      // 检查当前速度
      const velocity = body.getLinearVelocity()
      const speed = velocity.length()
      
      if (speed < 0.1) {
        // 速度极低，锁死车轮防止溜坡
        body.setDamping(linearDamping, angularDamping) // 恢复正常阻尼
        for (let i = 0; i < vehicle.getNumWheels(); i++) {
          vehicle.setBrake(10.0, i) // 施加物理刹车
          vehicle.applyEngineForce(0, i)
        }
      } else {
        // 还有速度，使用高阻尼减速
        body.setDamping(0.95, 0.95)
        for (let i = 0; i < vehicle.getNumWheels(); i++) {
          vehicle.setBrake(0, i) // 移除物理刹车
          vehicle.applyEngineForce(0, i)
        }
      }
    }
  }

  /**
   * 获取物理对象（通过机器人ID）
   */
  getObjectByRobotId(robotId: string): PhysicsObject | undefined {
    return this.objects.find((obj) => obj.robotId === robotId)
  }

  /**
   * 获取所有物理对象
   */
  getObjects(): PhysicsObject[] {
    return this.objects
  }

  /**
   * 移除刚体
   */
  removeRigidBody(body: any): void {
    if (!this.physicsWorld || !body) return
    this.physicsWorld.removeRigidBody(body)
  }

  /**
   * 设置刚体摩擦力
   */
  setBodyFriction(body: any, friction: number): void {
    if (!body) return
    body.setFriction(friction)
  }

  /**
   * 设置车辆车轮摩擦力
   */
  setVehicleWheelFriction(robotId: string, friction: number): void {
    const physicsObj = this.getObjectByRobotId(robotId)
    if (!physicsObj || !physicsObj.vehicle) return

    const vehicle = physicsObj.vehicle
    for (let i = 0; i < vehicle.getNumWheels(); i++) {
      const wheel = vehicle.getWheelInfo(i)
      wheel.set_m_frictionSlip(friction)
    }
  }

  /**
   * 清理物理世界
   */
  cleanup(): void {
    if (!this.physicsWorld) return

    // 移除所有物体
    for (const obj of this.objects) {
      this.physicsWorld.removeRigidBody(obj.body)
      if (obj.vehicle) {
        this.physicsWorld.removeAction(obj.vehicle)
      }
    }

    this.objects = []
    this.physicsWorld = null

    console.log('[Ammo.js] 物理世界已清理')
  }
}

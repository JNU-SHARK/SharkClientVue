# 车辆物理系统完整指南

## 📋 概述

SharkClient 使用 **Ammo.js**（Bullet Physics 的 WebAssembly 移植版）实现高保真车辆物理模拟。系统采用 `btRaycastVehicle` 提供基于轮子摩擦力的真实驾驶体验。

### 核心特性

- ✅ **麦克纳姆轮全向底盘**：支持 360° 全向移动
- ✅ **三轴云台系统**：Yaw/Pitch/Roll 独立控制
- ✅ **真实轮子物理**：基于摩擦力驱动，非质心加力
- ✅ **实时轮子动画**：旋转速度与车速同步
- ✅ **鼠标云台控制**：第一人称瞄准系统
- ✅ **可配置物理参数**：16 个独立调节参数

---

## 🏗️ 车辆结构

### 层级架构

```
机器人 Group (robot_root)
├── 底盘 (chassis) - 600mm×450mm×150mm
│   └── 碰撞形状: btBoxShape
├── 麦克纳姆轮 × 4
│   ├── wheel_fl (前左) - 滚轮左斜 -45°
│   ├── wheel_fr (前右) - 滚轮右斜 +45°
│   ├── wheel_bl (后左) - 滚轮右斜 +45°
│   └── wheel_br (后右) - 滚轮左斜 -45°
└── 云台系统 (gimbal)
    └── Yaw 轴 (gimbal_yaw) - 水平旋转 ±180°
        └── Pitch 轴 (gimbal_pitch) - 俯仰旋转 ±30°
            └── Roll 轴 (gimbal_roll) - 横滚（预留）
                ├── 枪管 (barrel) - Ø25mm × 350mm
                └── 准星标记 (sight_marker) - 第一人称定位点
```

### 麦克纳姆轮配置

**"X" 型布局**（标准麦克纳姆轮配置）：

```
前左(FL) ＼    ／ 前右(FR)
          ＼／
          ／＼
后左(BL) ／    ＼ 后右(BR)

滚轮方向：
- FL & BR: -45° (左斜)
- FR & BL: +45° (右斜)
```

**移动模式**：

- **前进/后退**：4 轮同向旋转
- **左右平移**：对角轮反向旋转（未来实现）
- **原地旋转**：左右轮反向旋转

---

## ⚙️ 物理参数详解

### 1. 车辆参数

| 参数            | 默认值  | 范围    | 说明                         |
| --------------- | ------- | ------- | ---------------------------- |
| **vehicleMass** | 15.0 kg | 5-30 kg | 车辆总质量，影响加速度和惯性 |

**公式**：`F = ma` → 质量越大，相同力下加速度越小

### 2. 电机参数

| 参数             | 默认值 | 范围       | 说明                       |
| ---------------- | ------ | ---------- | -------------------------- |
| **motorPower**   | 120 W  | 40-200 W   | 电机额定功率，影响最高速度 |
| **motorTorque**  | 0.5 Nm | 0.1-2.0 Nm | 电机扭矩，影响起步加速     |
| **powerPercent** | 50%    | 10-100%    | 功率限制（油门深度）       |
| **maxRPM**       | 6000   | -          | 电机最大转速（显示用）     |

**驱动力计算**：

```typescript
baseTorqueForce = motorTorque × 200         // 扭矩贡献
powerBasedForce = motorPower × 2            // 功率贡献
massAdjustment = √(vehicleMass / 15.0)      // 质量补偿

maxEngineForce = (baseTorqueForce + powerBasedForce) × (powerPercent / 100) × massAdjustment
actualForce = maxEngineForce × (boost ? 1.5 : 1.0)
```

### 3. 悬挂系统

| 参数                      | 默认值 | 范围     | 说明               |
| ------------------------- | ------ | -------- | ------------------ |
| **suspensionStiffness**   | 20.0   | 5-50     | 弹簧刚度，越大越硬 |
| **suspensionDamping**     | 2.3    | 0.5-5.0  | 阻尼系数，吸收震动 |
| **suspensionCompression** | 4.4    | 1.0-10.0 | 压缩阻尼，控制下压 |
| **suspensionRestLength**  | 0.1 m  | -        | 悬挂自然长度       |
| **maxSuspensionTravel**   | 0.05 m | -        | 最大压缩行程       |

**刚度与阻尼关系**：

- **刚度高 + 阻尼低**：弹跳明显，适合越野
- **刚度高 + 阻尼高**：硬朗稳定，适合赛道
- **刚度低 + 阻尼高**：柔软舒适，适合日常

### 4. 轮胎参数

| 参数              | 默认值 | 范围        | 说明                 |
| ----------------- | ------ | ----------- | -------------------- |
| **wheelRadius**   | 0.06 m | 0.03-0.15 m | 轮子半径（6cm）      |
| **wheelFriction** | 1000.0 | 100-2000    | 摩擦系数，影响抓地力 |
| **rollInfluence** | 0.1    | 0.0-1.0     | 侧翻影响，越小越稳定 |

**摩擦力公式**：`F_friction = μ × N`

- `μ` = wheelFriction（摩擦系数）
- `N` = 法向力（车重）

### 5. 运动阻尼

| 参数               | 默认值 | 范围    | 说明                   |
| ------------------ | ------ | ------- | ---------------------- |
| **linearDamping**  | 0.2    | 0.0-1.0 | 线性阻尼，减缓直线运动 |
| **angularDamping** | 0.5    | 0.0-2.0 | 角阻尼，减缓旋转运动   |

**阻尼效果**：

- `0.0`：无阻尼，惯性运动永不停止
- `0.5`：中等阻尼，真实空气阻力
- `1.0`：高阻尼，快速停止

### 6. 控制参数

| 参数                | 默认值 | 范围    | 说明       |
| ------------------- | ------ | ------- | ---------- |
| **turnSensitivity** | 50%    | 10-100% | 转向灵敏度 |

**转向角度**：`steerAngle = maxSteer × (turnSensitivity / 100) × input`

---

## 🎮 控制系统

### 键盘控制

| 按键      | 功能      | 说明                     |
| --------- | --------- | ------------------------ |
| **W**     | 前进      | 4 轮正转                 |
| **S**     | 后退      | 4 轮反转                 |
| **Q**     | 左转      | 转向角 -maxSteer         |
| **E**     | 右转      | 转向角 +maxSteer         |
| **Shift** | 加速      | 力 × 1.5                 |
| **A/D**   | 左/右平移 | （预留，麦克纳姆轮特性） |

### 鼠标云台控制

| 操作             | 功能          | 参数                  |
| ---------------- | ------------- | --------------------- |
| **鼠标左右移动** | Yaw 旋转      | 灵敏度 0.002 rad/px   |
| **鼠标上下移动** | Pitch 俯仰    | 限制 ±30°（±π/6 rad） |
| **左 Alt 键**    | 解锁/锁定鼠标 | 切换云台控制          |

**云台角度限制**：

```typescript
// Yaw: 无限制（360° 旋转）
gimbalYawAngle -= deltaX × 0.002

// Pitch: 限制 ±30°
gimbalPitchAngle -= deltaY × 0.002
gimbalPitchAngle = clamp(gimbalPitchAngle, -π/6, π/6)
```

### 视角控制

| 按键    | 功能     | 说明                           |
| ------- | -------- | ------------------------------ |
| **C**   | 回中视角 | 第三人称相机回正后方           |
| **Tab** | 切换视角 | 第一/第三人称切换（MapView3D） |

---

## 🎥 相机系统

### 第一人称视角

**位置**：枪管上方准星位置（sight_marker）

```typescript
// 获取准星世界位置
sightMarker.getWorldPosition(sightWorldPos)

// 稍微后退避免模型遮挡
backOffset = barrelDirection × (-0.05) // 5cm
cameraPos = sightWorldPos + backOffset

// 看向远处
lookAtTarget = sightWorldPos + barrelDirection × 20 // 20m
```

**特点**：

- ✅ 视角跟随云台 Yaw/Pitch
- ✅ 不会被枪管遮挡
- ✅ 快速响应（lerp = 0.25）

### 第三人称视角（GTA 风格）

**位置**：机器人后上方

```typescript
// 获取底盘朝向
robotForward = (0, 0, 1).rotateY(robot.rotation.y)

// 相机位置
backwardOffset = robotForward × (-2.5)  // 后退 2.5m
upwardOffset = (0, 1.2, 0)              // 抬高 1.2m
cameraPos = robotPos + backwardOffset + upwardOffset

// 看向机器人中心稍微上方
lookAtTarget = robotPos + (0, 0.3, 0)
```

**特点**：

- ✅ 只跟随底盘旋转，不跟随云台
- ✅ 平滑跟随（lerp = 0.1）
- ✅ C 键快速回中

---

## 🔧 物理引擎实现

### Ammo.js 集成

**加载方式**：

```typescript
// main/index.ts
const ammoScript = document.createElement('script')
ammoScript.src = 'app://ammo.wasm.js'
document.head.appendChild(ammoScript)
```

**CSP 配置**：

```html
<!-- renderer/index.html -->
<meta
  http-equiv="Content-Security-Policy"
  content="script-src 'self' 'wasm-unsafe-eval' app: https://www.gstatic.com"
/>
```

### btRaycastVehicle 原理

**车轮射线检测**：

```
      车身
    ┌──────┐
    │      │
    │      │ 悬挂弹簧
    │      │
    └──┬───┘
       │ ← Raycast（射线）
       ↓
     ═══════ 地面
```

**力的传递路径**：

```
电机扭矩 → applyEngineForce(engineForce, wheelIndex)
         → 轮子旋转
         → 地面摩擦力 (F = μN)
         → 推动车身移动
```

**优势**：

- ✅ **真实物理**：基于摩擦力，非质心直接加力
- ✅ **自动悬挂**：射线长度 = 悬挂压缩量
- ✅ **稳定性高**：Bullet Physics 久经考验
- ✅ **性能优越**：WASM 编译，接近原生速度

### 关键代码

**车辆创建**：

```typescript
// ammo-physics.ts
createVehicle(mesh, position, mass, robotId, params) {
  // 1. 创建底盘刚体
  const chassisShape = new Ammo.btBoxShape(btVector3(w/2, h/2, l/2))
  const body = new Ammo.btRigidBody(rbInfo)

  // 2. 创建车辆
  const vehicle = new Ammo.btRaycastVehicle(tuning, body, raycaster)

  // 3. 添加 4 个车轮
  for (let i = 0; i < 4; i++) {
    vehicle.addWheel(
      wheelPosition,
      wheelDirection,  // (0, -1, 0)
      wheelAxle,       // (-1, 0, 0)
      suspensionRestLength,
      wheelRadius,
      tuning,
      isFrontWheel
    )
  }

  // 4. 配置车轮属性
  wheel.set_m_suspensionStiffness(stiffness)
  wheel.set_m_wheelsDampingRelaxation(damping)
  wheel.set_m_frictionSlip(friction)
}
```

**驱动控制**：

```typescript
driveVehicle(physicsObj, input, params) {
  // 计算引擎力
  const engineForce = calculateForce(params) × input.forward
  const steerValue = maxSteer × input.turn

  // 应用到所有轮子
  for (let i = 0; i < 4; i++) {
    vehicle.applyEngineForce(engineForce, i)
    if (i < 2) vehicle.setSteeringValue(steerValue, i) // 前轮转向
  }
}
```

---

## 🎨 轮子动画系统

### 旋转计算

**物理公式**：

```
线速度 v = ωr
角速度 ω = v / r

其中：
- v: 车辆速度 (m/s)
- r: 轮半径 (m)
- ω: 角速度 (rad/s)
```

**实现代码**：

```typescript
updateWheelRotation(robot, deltaTime) {
  // 计算车速
  let forward = 0
  if (keys.w) forward += 1
  if (keys.s) forward -= 1
  const speed = keys.shift ? robot.speed × 2 : robot.speed
  const actualSpeed = speed × forward

  // 轮子旋转速度
  const wheelRadius = 0.1
  const rotationSpeed = (actualSpeed / wheelRadius) × deltaTime

  // 更新所有轮子
  wheelNames.forEach(name => {
    const rotatingPart = robot.mesh.getObjectByName(name).getObjectByName('rotating_part')
    rotatingPart.rotation.x += rotationSpeed // 绕 X 轴旋转
  })
}
```

### 麦克纳姆滚轮结构

**每个轮子包含**：

- 1 个主轮体（CylinderGeometry）
- 8 个滚轮（45° 倾斜小圆柱）

**滚轮布局**：

```typescript
for (let i = 0; i < 8; i++) {
  const angle = (i / 8) × 2π
  roller.position.x = cos(angle) × r × 0.85
  roller.position.y = sin(angle) × r × 0.85
  roller.rotation.x = isLeftDiagonal ? -π/4 : π/4
}
```

---

## 📊 性能优化

### 物理步进

**固定时间步**（推荐）：

```typescript
const fixedTimeStep = 1 / 60 // 60 FPS
const maxSubSteps = 3

physicsWorld.stepSimulation(deltaTime, maxSubSteps, fixedTimeStep)
```

**优势**：

- ✅ 稳定性高，不受帧率影响
- ✅ 确定性强，便于调试
- ✅ 避免物理抖动

### 碰撞优化

**简化碰撞形状**：

```typescript
// ✅ 使用简单形状
const chassisShape = new btBoxShape(...)  // 盒子

// ❌ 避免复杂网格
const meshShape = new btBvhTriangleMeshShape(...)  // 三角网格
```

**静态地形**：

```typescript
// 地形使用 btStaticPlaneShape
const groundShape = new btStaticPlaneShape(btVector3(0, 1, 0), 0)
groundBody.setMassProps(0, btVector3(0, 0, 0)) // 质量 = 0
```

### 渲染同步

**位置同步**（每帧）：

```typescript
// MapView3D.vue
function syncPhysicsToVisuals() {
  ammoWorld.getObjects().forEach((obj) => {
    if (obj.vehicle) {
      // 同步底盘
      const transform = obj.body.getWorldTransform()
      const pos = transform.getOrigin()
      const quat = transform.getRotation()
      obj.mesh.position.set(pos.x(), pos.y(), pos.z())
      obj.mesh.quaternion.set(quat.x(), quat.y(), quat.z(), quat.w())

      // 同步轮子（可选，性能考虑可省略）
      for (let i = 0; i < 4; i++) {
        const wheelTransform = obj.vehicle.getWheelTransformWS(i)
        // ... 更新轮子位置
      }
    }
  })
}
```

---

## 🔬 调试工具

### 物理可视化

**开启调试绘制**：

```typescript
const debugDrawer = new Ammo.btDebugDrawer()
debugDrawer.setDebugMode(
  Ammo.DebugDrawModes.DBG_DrawWireframe | Ammo.DebugDrawModes.DBG_DrawContactPoints
)
physicsWorld.setDebugDrawer(debugDrawer)
```

### 控制台日志

**关键事件**：

```typescript
console.log('[Physics] 创建车辆', { mass, position, params })
console.log('[Physics] 引擎力', engineForce, '转向角', steerValue)
console.log('[Physics] 车速', velocity.length(), 'm/s')
```

### 参数调优工作流

1. **调整单一变量**：每次只改一个参数
2. **对比测试**：记录默认值和新值的表现
3. **极端值测试**：测试参数边界（最小/最大值）
4. **保存配置**：使用 XML 配置文件（见下节）

---

## 📄 配置文件系统

### 车辆物理配置文件

**位置**：`resources/VehiclePhysics/*.xml`

**示例**：`infantry.xml`（步兵机器人）

```xml
<?xml version="1.0" encoding="UTF-8"?>
<VehiclePhysics id="infantry" name="步兵机器人">
  <!-- 基础属性 -->
  <Base>
    <mass>15.0</mass>
    <chassisSize width="0.45" height="0.15" length="0.6"/>
  </Base>

  <!-- 电机参数 -->
  <Motor>
    <power>120</power> <!-- W -->
    <torque>0.5</torque> <!-- Nm -->
    <maxRPM>6000</maxRPM>
    <powerPercent>50</powerPercent>
  </Motor>

  <!-- 悬挂系统 -->
  <Suspension>
    <stiffness>20.0</stiffness>
    <damping>2.3</damping>
    <compression>4.4</compression>
    <restLength>0.1</restLength>
    <maxTravel>0.05</maxTravel>
  </Suspension>

  <!-- 轮胎参数 -->
  <Wheels>
    <radius>0.06</radius> <!-- m -->
    <friction>1000.0</friction>
    <rollInfluence>0.1</rollInfluence>
  </Wheels>

  <!-- 运动阻尼 -->
  <Damping>
    <linear>0.2</linear>
    <angular>0.5</angular>
  </Damping>

  <!-- 控制参数 -->
  <Control>
    <turnSensitivity>50</turnSensitivity>
  </Control>
</VehiclePhysics>
```

**加载与应用**：

```typescript
// 加载配置
const config = await loadVehiclePhysicsConfig('infantry')

// 创建车辆
ammoWorld.createVehicle(mesh, position, config.mass, robotId, {
  motorPower: config.motor.power,
  motorTorque: config.motor.torque,
  suspensionStiffness: config.suspension.stiffness
  // ... 其他参数
})
```

---

## 🚀 未来扩展

### 麦克纳姆轮全向移动

**原理**：

```
前进：  左前↑ 右前↑ 左后↑ 右后↑
后退：  左前↓ 右前↓ 左后↓ 右后↓
左移：  左前↓ 右前↑ 左后↑ 右后↓
右移：  左前↑ 右前↓ 左后↓ 右后↑
左旋：  左前↓ 右前↑ 左后↓ 右后↑
右旋：  左前↑ 右前↓ 左后↑ 右后↓
```

**实现思路**：

```typescript
// 根据输入计算各轮子速度
const speeds = calculateMecanumSpeeds(forward, strafe, turn)
vehicle.applyEngineForce(speeds.fl, 0) // 前左
vehicle.applyEngineForce(speeds.fr, 1) // 前右
vehicle.applyEngineForce(speeds.bl, 2) // 后左
vehicle.applyEngineForce(speeds.br, 3) // 后右
```

### 云台自动稳定

**目标**：云台始终指向目标，抵消车身晃动

```typescript
// 获取目标方向
const targetDirection = target.position - gimbal.position

// 计算需要的 Yaw/Pitch
const targetYaw = atan2(targetDirection.x, targetDirection.z)
const targetPitch = atan2(targetDirection.y, sqrt(x² + z²))

// PID 控制器平滑跟踪
gimbalYaw += pidYaw.calculate(targetYaw - currentYaw, dt)
gimbalPitch += pidPitch.calculate(targetPitch - currentPitch, dt)
```

### 碰撞检测与响应

**子弹碰撞**：

```typescript
// 射线检测
const raycaster = new THREE.Raycaster(barrelPos, barrelDirection)
const intersects = raycaster.intersectObjects(targets)

if (intersects.length > 0) {
  const hit = intersects[0]
  applyDamage(hit.object.userData.id, damageAmount)
  createImpactEffect(hit.point, hit.normal)
}
```

### 地形交互

**坡度检测**：

```typescript
const groundNormal = getGroundNormal(position)
const slopeAngle = acos(groundNormal.dot(Vector3(0, 1, 0)))

if (slopeAngle > maxClimbAngle) {
  // 太陡，减速或停止
  engineForce × cos(slopeAngle)
}
```

---

## 📚 参考资料

### 官方文档

- **Ammo.js GitHub**: https://github.com/kripken/ammo.js/
- **Bullet Physics**: https://pybullet.org/wordpress/
- **btRaycastVehicle**: https://github.com/bulletphysics/bullet3/blob/master/src/BulletDynamics/Vehicle/btRaycastVehicle.h

### 教程资源

- **Three.js + Ammo.js**: https://github.com/lo-th/Oimo.js
- **车辆物理详解**: https://www.gamedeveloper.com/programming/car-physics-for-games

### 调试技巧

1. **降低时间步**：观察慢动作物理
2. **打印力与速度**：监控异常数值
3. **可视化射线**：绘制车轮 Raycast
4. **对比真实视频**：参考 RoboMaster 比赛录像

---

## 📞 技术支持

遇到问题？

1. 检查控制台是否有 `[Ammo.js]` 错误
2. 确认 `ammo.wasm.js` 加载成功
3. 验证物理参数在合理范围内
4. 查看 `docs/builder/` 下的其他文档

**最后更新**：2025-12-04  
**维护者**：SharkClient 开发团队

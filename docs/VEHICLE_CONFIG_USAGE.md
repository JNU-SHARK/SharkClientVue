# 车辆物理配置系统使用指南

## 📁 配置文件位置

```
resources/VehiclePhysics/
├── infantry.xml      # 步兵机器人
├── hero.xml         # 英雄机器人
├── sentry.xml       # 哨兵机器人
├── engineer.xml     # 工程机器人
└── drone.xml        # 空中机器人（地面模式）
```

## 🔧 使用方法

### 1. 加载配置

```typescript
import {
  loadVehiclePhysicsConfig,
  convertToPhysicsParams
} from '@renderer/utils/vehicle-physics-loader'

// 加载步兵配置
const infantryConfig = await loadVehiclePhysicsConfig('infantry')

// 转换为物理引擎参数
const physicsParams = convertToPhysicsParams(infantryConfig)

console.log(infantryConfig.name) // "步兵机器人"
console.log(physicsParams.vehicleMass) // 15.0
```

### 2. 应用到物理引擎

```typescript
// MapView3D.vue 或 RobotManager.ts

// 创建车辆时使用配置参数
const config = await loadVehiclePhysicsConfig('hero')
const params = convertToPhysicsParams(config)

ammoWorld.createVehicle(
  robotMesh,
  position,
  params.vehicleMass, // 使用配置的质量
  robotId,
  params // 传递所有参数
)
```

### 3. 列出所有配置

```typescript
import { listVehiclePhysicsConfigs } from '@renderer/utils/vehicle-physics-loader'

const configs = await listVehiclePhysicsConfigs()
// [
//   { id: 'infantry', name: '步兵机器人' },
//   { id: 'hero', name: '英雄机器人' },
//   ...
// ]
```

### 4. 在 UI 中选择配置

```vue
<template>
  <el-select v-model="selectedVehicleType" @change="onVehicleChange">
    <el-option
      v-for="config in vehicleConfigs"
      :key="config.id"
      :label="config.name"
      :value="config.id"
    />
  </el-select>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import {
  listVehiclePhysicsConfigs,
  loadVehiclePhysicsConfig
} from '@renderer/utils/vehicle-physics-loader'

const vehicleConfigs = ref<Array<{ id: string; name: string }>>([])
const selectedVehicleType = ref('infantry')

onMounted(async () => {
  vehicleConfigs.value = await listVehiclePhysicsConfigs()
})

async function onVehicleChange(vehicleId: string) {
  const config = await loadVehiclePhysicsConfig(vehicleId)
  // 应用配置...
}
</script>
```

## 📝 配置文件格式

### 完整示例（infantry.xml）

```xml
<?xml version="1.0" encoding="UTF-8"?>
<VehiclePhysics id="infantry" name="步兵机器人">
  <!-- 基础属性 -->
  <Base>
    <mass>15.0</mass> <!-- kg -->
    <chassisSize width="0.45" height="0.15" length="0.6"/> <!-- m -->
    <description>标准步兵机器人，平衡型配置</description>
  </Base>

  <!-- 电机参数 -->
  <Motor>
    <power>120</power> <!-- W -->
    <torque>0.5</torque> <!-- Nm -->
    <maxRPM>6000</maxRPM>
    <powerPercent>50</powerPercent> <!-- 默认功率限制 -->
  </Motor>

  <!-- 悬挂系统 -->
  <Suspension>
    <stiffness>20.0</stiffness>
    <damping>2.3</damping>
    <compression>4.4</compression>
    <restLength>0.1</restLength> <!-- m -->
    <maxTravel>0.05</maxTravel> <!-- m -->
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
    <maxSpeed>3.0</maxSpeed> <!-- m/s -->
  </Control>

  <!-- 云台限制 -->
  <Gimbal>
    <yawMin>-180</yawMin> <!-- 度 -->
    <yawMax>180</yawMax>
    <pitchMin>-30</pitchMin>
    <pitchMax>30</pitchMax>
    <rollMin>0</rollMin>
    <rollMax>0</rollMax>
    <mouseSensitivity>0.002</mouseSensitivity> <!-- rad/px -->
  </Gimbal>
</VehiclePhysics>
```

## 🎛️ 参数说明

### 基础属性（Base）

| 参数        | 类型   | 说明                              |
| ----------- | ------ | --------------------------------- |
| mass        | number | 车辆总质量（kg）                  |
| chassisSize | 属性   | width/height/length 底盘尺寸（m） |
| description | string | 配置描述                          |

### 电机参数（Motor）

| 参数         | 类型   | 单位 | 说明                   |
| ------------ | ------ | ---- | ---------------------- |
| power        | number | W    | 额定功率，影响最高速度 |
| torque       | number | Nm   | 额定扭矩，影响起步加速 |
| maxRPM       | number | RPM  | 最大转速               |
| powerPercent | number | %    | 默认功率限制           |

**驱动力计算**：

```
baseTorqueForce = torque × 200
powerBasedForce = power × 2
massAdjustment = √(mass / 15kg)
maxEngineForce = (baseTorqueForce + powerBasedForce) × (powerPercent/100) × massAdjustment
```

### 悬挂系统（Suspension）

| 参数        | 类型   | 单位 | 说明                 |
| ----------- | ------ | ---- | -------------------- |
| stiffness   | number | -    | 弹簧刚度（5-50）     |
| damping     | number | -    | 阻尼系数（0.5-5.0）  |
| compression | number | -    | 压缩阻尼（1.0-10.0） |
| restLength  | number | m    | 自然长度             |
| maxTravel   | number | m    | 最大行程             |

### 轮胎参数（Wheels）

| 参数          | 类型   | 单位 | 说明                 |
| ------------- | ------ | ---- | -------------------- |
| radius        | number | m    | 轮子半径             |
| friction      | number | -    | 摩擦系数（100-2000） |
| rollInfluence | number | -    | 侧翻影响（0.0-1.0）  |

### 运动阻尼（Damping）

| 参数    | 类型   | 说明                |
| ------- | ------ | ------------------- |
| linear  | number | 线性阻尼（0.0-1.0） |
| angular | number | 角阻尼（0.0-2.0）   |

### 控制参数（Control）

| 参数            | 类型   | 单位 | 说明                 |
| --------------- | ------ | ---- | -------------------- |
| turnSensitivity | number | %    | 转向灵敏度（10-100） |
| maxSpeed        | number | m/s  | 最大速度             |

### 云台限制（Gimbal）

| 参数              | 类型   | 单位   | 说明             |
| ----------------- | ------ | ------ | ---------------- |
| yawMin/yawMax     | number | 度     | Yaw 轴旋转范围   |
| pitchMin/pitchMax | number | 度     | Pitch 轴旋转范围 |
| rollMin/rollMax   | number | 度     | Roll 轴旋转范围  |
| mouseSensitivity  | number | rad/px | 鼠标控制灵敏度   |

## 🚀 高级用法

### 运行时切换配置

```typescript
// 假设在 MapView3D.vue 中
const currentVehicleId = ref('infantry')

async function switchVehicle(newVehicleId: string) {
  // 1. 加载新配置
  const config = await loadVehiclePhysicsConfig(newVehicleId)
  const params = convertToPhysicsParams(config)

  // 2. 销毁当前车辆
  ammoWorld.removeVehicle(currentRobotId)

  // 3. 创建新车辆
  const robot = robotManager.createRobotMesh(newVehicleId)
  ammoWorld.createVehicle(robot, initialPos, params.vehicleMass, currentRobotId, params)

  currentVehicleId.value = newVehicleId
}
```

### 实时参数调节

```typescript
// HUD 驾驶设置面板
const drivingSettings = ref(convertToPhysicsParams(config))

watch(
  drivingSettings,
  (newParams) => {
    // 实时更新物理参数
    ammoWorld.updateVehicleParams(currentRobotId, newParams)
  },
  { deep: true }
)
```

### 保存自定义配置

```typescript
// 将用户调节的参数保存为新配置文件
function saveCustomConfig(name: string) {
  const configXml = `<?xml version="1.0" encoding="UTF-8"?>
<VehiclePhysics id="custom_${Date.now()}" name="${name}">
  <Base>
    <mass>${drivingSettings.value.vehicleMass}</mass>
    <chassisSize width="0.45" height="0.15" length="0.6"/>
  </Base>
  <!-- ... 其他参数 -->
</VehiclePhysics>`

  // 通过 IPC 保存文件
  window.api.saveVehiclePhysicsConfig(`custom_${Date.now()}`, configXml)
}
```

## 📊 性能对比

| 车型 | 质量 | 功率 | 最大速度 | 灵敏度 | 适用场景 |
| ---- | ---- | ---- | -------- | ------ | -------- |
| 步兵 | 15kg | 120W | 3.0m/s   | 50     | 全能平衡 |
| 英雄 | 25kg | 180W | 2.5m/s   | 40     | 高防护   |
| 哨兵 | 12kg | 100W | 3.5m/s   | 60     | 快速反应 |
| 工程 | 20kg | 150W | 2.8m/s   | 45     | 负重运输 |
| 空中 | 3kg  | 60W  | 4.5m/s   | 70     | 极速侦察 |

## 🔧 调试技巧

### 打印配置

```typescript
const config = await loadVehiclePhysicsConfig('infantry')
console.log(JSON.stringify(config, null, 2))
```

### 验证配置

```typescript
function validateConfig(config: VehiclePhysicsConfig): boolean {
  if (config.base.mass <= 0 || config.base.mass > 50) {
    console.error('质量超出范围:', config.base.mass)
    return false
  }
  if (config.motor.power <= 0) {
    console.error('功率必须大于0:', config.motor.power)
    return false
  }
  // ... 其他验证
  return true
}
```

## 📚 相关文档

- **物理引擎详解**：`docs/VEHICLE_PHYSICS_GUIDE.md`
- **3D 视图指南**：`docs/3D_VIEW_GUIDE.md`
- **项目结构**：`docs/builder/PROJECT_STRUCTURE.md`

## ❓ 常见问题

**Q: 如何创建新的车辆配置？**

A: 复制现有 XML 文件（如 `infantry.xml`），修改参数并重命名。

**Q: 配置修改后需要重启吗？**

A: 不需要，调用 `loadVehiclePhysicsConfig()` 重新加载即可。

**Q: 如何恢复默认配置？**

A: 从 `resources/VehiclePhysics/` 重新加载原始 XML 文件。

**Q: 参数调节没有效果？**

A: 确认已调用 `ammoWorld.updateVehicleParams()` 或重新创建车辆。

---

**最后更新**：2025-12-04  
**维护者**：SharkClient 开发团队

import * as THREE from 'three'

// 物理常数
const AIR_DENSITY = 1.205 // 空气密度 (kg/m³) at 20°C, 室内标准值

/**
 * 弹丸基本物理属性（用于轨迹计算）
 */
export interface ProjectileProperties {
  mass: number           // 质量 (kg)
  radius: number         // 半径 (m)
  area: number           // 迎风面积 (m²)
  dragCoefficient: number // 空气阻力系数
}

/**
 * 弹丸碰撞物理属性（用于 Ammo.js 物理模拟）
 */
export interface ProjectileCollisionProperties {
  restitution: number    // 恢复系数（弹性）
  staticFriction: number // 静摩擦系数
  dynamicFriction: number // 动摩擦系数
  rollingFriction: number // 滚动摩擦系数
}

/**
 * 42mm 弹丸物理参数
 * 基于坑洼表面硬橡胶球（邵氏90A）实测数据
 */
export const AMMO_42MM: ProjectileProperties = {
  mass: 0.0445,           // 44.5g 实测质量
  radius: 0.021,          // 42mm / 2 = 21mm
  area: 1.385e-3,         // 迎风面积 π×(0.021)² ≈ 1.385e-3 m²
  dragCoefficient: 0.40   // 坑洼表面湍流边界层，比光滑球(0.52)降低23%
}

/**
 * 42mm 弹丸碰撞参数
 */
export const AMMO_42MM_COLLISION: ProjectileCollisionProperties = {
  restitution: 0.49,      // 坑洼表面碰撞吸能，略低于光滑球(0.5)
  staticFriction: 0.38,   // 坑洼增加粗糙度，比光滑球(0.35)提升8%
  dynamicFriction: 0.28,  // 滑动摩擦增益，比光滑球(0.25)提升12%
  rollingFriction: 0.020  // 坑洼增加滚动阻力，比光滑球(0.015)略高
}

/**
 * 17mm 弹丸物理参数
 * 基于 TPU 材质（邵氏90A）实测数据
 * 材质密度约 1180 kg/m³，符合 TPU 特性
 */
export const AMMO_17MM: ProjectileProperties = {
  mass: 0.0032, // 3.2g 实测质量
  radius: 0.0084, // 16.8mm / 2 = 8.4mm
  area: 2.217e-4, // 迎风面积 π×(0.0084)² ≈ 2.217e-4 m²
  dragCoefficient: 0.47 // TPU 表面略粗糙，低速下湍流稳定
}

/**
 * 17mm 弹丸碰撞参数
 * 基于 TPU 材质弹性特性
 */
export const AMMO_17MM_COLLISION: ProjectileCollisionProperties = {
  restitution: 0.58, // 邵氏90A TPU 中等弹性，e=√0.34≈0.58
  staticFriction: 0.40, // TPU 表面摩擦力比硬橡胶略高
  dynamicFriction: 0.30, // 滑动摩擦，符合 TPU 滑动特性
  rollingFriction: 0.025 // 抑制无意义滚动，提升轨迹稳定性
}

/**
 * 计算空气动力学力 (主要是阻力)
 * @param velocity 当前速度向量 (m/s)
 * @param properties 弹丸属性
 * @returns 受力向量 (N)
 */
export function calculateAerodynamicForce(
  velocity: THREE.Vector3,
  properties: ProjectileProperties = AMMO_42MM
): THREE.Vector3 {
  const speed = velocity.length()
  
  // 如果速度极小，忽略阻力
  if (speed < 0.1) {
    return new THREE.Vector3(0, 0, 0)
  }

  // 1. 计算阻力 (Drag Force)
  // Fd = 0.5 * rho * v^2 * Cd * A
  // 方向与速度相反
  
  const Cd = properties.dragCoefficient
  const area = properties.area

  const dragMagnitude = 0.5 * AIR_DENSITY * (speed * speed) * Cd * area
  
  const dragForce = velocity.clone().normalize().multiplyScalar(-dragMagnitude)

  return dragForce
}

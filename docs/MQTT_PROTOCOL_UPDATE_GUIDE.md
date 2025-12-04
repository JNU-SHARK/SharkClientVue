# MQTT 协议更新指南

## 更新概述

已根据 `messages.proto` V1.0.0 (20251127) 创建了全新的 MQTT 协议定义文件。

## 已完成的工作

### 1. 新协议文件创建 ✅

- **文件**: `src/main/mqtt-protocol.ts` (已替换)
- **备份**: `src/main/mqtt-protocol.backup.ts` (旧版本)
- **内容**: 完整的 33 种 RoboMaster 2026 消息类型定义

### 2. 渲染器协议文件同步 ✅

- **文件**: `src/renderer/src/utils/mqtt_protocol.ts`
- **状态**: 已从主进程版本复制

### 3. mqtt-service.ts 更新 ✅

- **文件**: `src/main/mqtt-service.ts`
- **改动**: 更新了消息类型的 switch-case 处理
- **新支持的事件**:
  - `mqtt-game-status` - 比赛状态
  - `mqtt-robot-dynamic` - 机器人动态状态
  - `mqtt-robot-static` - 机器人静态状态
  - `mqtt-robot-position` - 机器人位置
  - `mqtt-global-unit` - 全局单位状态
  - `mqtt-event` - 事件通知
  - `mqtt-buff` - Buff 信息

## 新协议支持的消息类型 (33种)

### 比赛控制 (5种)

1. `RemoteControl` - 遥控输入 (客户端→服务器, 75Hz)
2. `GameStatus` - 比赛状态 (服务器→客户端, 5Hz)
3. `GlobalUnitStatus` - 全局单位状态 (1Hz)
4. `GlobalLogisticsStatus` - 后勤状态 (1Hz)
5. `GlobalSpecialMechanism` - 特殊机制 (1Hz)

### 事件与统计 (3种)

6. `Event` - 全局事件通知 (触发式)
7. `RobotInjuryStat` - 机器人受伤统计 (1Hz)
8. `PenaltyInfo` - 判罚信息 (触发式)

### 机器人状态 (6种)

9. `RobotStaticStatus` - 静态属性 (1Hz)
10. `RobotDynamicStatus` - 动态状态 (10Hz)
11. `RobotModuleStatus` - 模块状态 (1Hz)
12. `RobotPosition` - 位置信息 (1Hz)
13. `RobotRespawnStatus` - 复活状态 (1Hz)
14. `Buff` - Buff 效果 (触发+1Hz)

### 地图与导航 (3种)

15. `RobotPathPlanInfo` - 哨兵轨迹规划 (1Hz)
16. `MapClickInfoNotify` - 地图点击标记 (触发式)
17. `RaderInfoToClient` - 雷达信息 (1Hz)

### 自定义数据 (1种)

18. `CustomByteBlock` - 自定义数据流 (50Hz)

### 工程装配 (2种)

19. `AssemblyCommand` - 装配指令 (客户端→服务器, 1Hz)
20. `TechCoreMotionStateSync` - 科技核心状态 (1Hz)

### 性能选择 (2种)

21. `RobotPerformanceSelectionCommand` - 性能选择指令 (1Hz)
22. `RobotPerformanceSelectionSync` - 性能选择同步 (1Hz)

### 英雄部署 (2种)

23. `HeroDeployModeEventCommand` - 部署指令 (1Hz)
24. `DeployModeStatusSync` - 部署状态同步 (1Hz)

### 能量机关 (2种)

25. `RuneActivateCommand` - 能量机关激活指令 (1Hz)
26. `RuneStatusSync` - 能量机关状态同步 (1Hz)

### 哨兵控制 (3种)

27. `SentinelStatusSync` - 哨兵状态同步 (1Hz)
28. `GuardCtrlCommand` - 哨兵控制指令 (1Hz)
29. `GuardCtrlResult` - 控制结果反馈 (1Hz)

### 飞镖系统 (2种)

30. `DartCommand` - 飞镖控制指令 (1Hz)
31. `DartSelectTargetStatusSync` - 飞镖目标状态同步 (1Hz)

### 空中支援 (2种)

32. `AirSupportCommand` - 空中支援指令 (1Hz)
33. `AirSupportStatusSync` - 空中支援状态反馈 (1Hz)

## 待完成的工作

### 1. mqtt_data.ts Pinia Store 更新 ⏸️

**文件**: `src/renderer/src/store/modules/mqtt_data.ts`

**当前状态**: 仍使用旧的消息类型 (RobotStatus, Detection 等)

**建议方案**:

- **选项 A (渐进式)**: 保留旧类型作为兼容层,逐步添加新类型支持
- **选项 B (完全重写)**: 创建新的 store 模块处理新协议,旧 store 标记为 deprecated

**推荐**: 选项 A,在现有基础上扩展

### 2. Preload IPC 类型定义更新 ⏸️

**文件**: `src/preload/index.d.ts`

**需要添加**:

```typescript
export interface RobotAPI {
  // 新增监听器
  onGameStatus: (callback: (status: GameStatus) => void) => () => void
  onGlobalUnitStatus: (callback: (status: GlobalUnitStatus) => void) => () => void
  onRobotDynamic: (callback: (status: RobotDynamicStatus) => void) => () => void
  onRobotStatic: (callback: (status: RobotStaticStatus) => void) => () => void
  onEvent: (callback: (event: Event) => void) => () => void
  onBuff: (callback: (buff: Buff) => void) => () => void
  // ... 其他类型
}
```

### 3. Dashboard 组件更新 ⏸️

**文件**: `src/renderer/src/views/Dashboard.vue`

**需要更新**:

- 移除对旧消息类型的监听
- 添加对新消息类型的监听
- 更新状态显示逻辑

### 4. 类型检查与测试 ⏸️

**当前错误**: mqtt_data.ts 中有未使用的导入

**解决方案**: 实际使用导入的类型或移除

## 迁移步骤建议

### 阶段 1: 兼容层 (立即)

```typescript
// 在新协议文件末尾添加旧类型别名
export type RobotStatus = RobotDynamicStatus & RobotStaticStatus & RobotPosition
export interface Detection {
  // 映射到新的检测相关消息
}
```

### 阶段 2: Store 扩展 (本周)

- 添加新消息类型的状态变量
- 保持旧 API 不变
- 内部逐步使用新类型

### 阶段 3: 组件更新 (下周)

- Dashboard 迁移到新消息类型
- 其他组件跟进

### 阶段 4: 清理 (下下周)

- 移除旧类型兼容层
- 清理未使用的代码
- 文档更新

## Topic 命名建议

为了配合新的消息类型,建议使用以下 topic 命名规范:

```
shark/game/status          -> GameStatus
shark/robot/{id}/dynamic   -> RobotDynamicStatus
shark/robot/{id}/static    -> RobotStaticStatus
shark/robot/{id}/position  -> RobotPosition
shark/robot/{id}/module    -> RobotModuleStatus
shark/global/unit          -> GlobalUnitStatus
shark/global/logistics     -> GlobalLogisticsStatus
shark/event                -> Event
shark/buff/{id}            -> Buff
shark/penalty              -> PenaltyInfo
shark/radar                -> RaderInfoToClient
shark/sentinel/status      -> SentinelStatusSync
shark/rune/status          -> RuneStatusSync
shark/air/status           -> AirSupportStatusSync
```

## 测试计划

### 单元测试

- [ ] 各消息类型的 Protobuf 解码
- [ ] Topic 类型推断准确性
- [ ] 数据转换正确性

### 集成测试

- [ ] MQTT 服务器连接
- [ ] 消息接收与解析
- [ ] Store 状态更新
- [ ] UI 组件响应

### 性能测试

- [ ] 高频消息处理 (10Hz, 50Hz, 75Hz)
- [ ] 内存占用
- [ ] CPU 使用率

## 注意事项

1. **向后兼容**: 旧的客户端可能仍在使用旧协议
2. **频率限制**: 注意高频消息 (75Hz RemoteControl, 50Hz CustomByteBlock)
3. **Protobuf 编码**: 确保与服务器端 Protobuf 定义一致
4. **错误处理**: 添加完善的解析失败降级逻辑

## 相关文件

- 新协议: `src/main/mqtt-protocol.ts`
- 旧协议备份: `src/main/mqtt-protocol.backup.ts`
- MQTT 服务: `src/main/mqtt-service.ts`
- 渲染器协议: `src/renderer/src/utils/mqtt_protocol.ts`
- Store: `src/renderer/src/store/modules/mqtt_data.ts`
- Protobuf 定义: `src/main/proto/messages.proto`

## 参考文档

- RoboMaster 2026 比赛规则
- Protobuf 官方文档
- MQTT.js 文档
- Pinia 状态管理文档

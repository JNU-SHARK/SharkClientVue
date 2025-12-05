# HUD 组件 MQTT 数据绑定和配置指南

本文档详细说明如何为 HUD 窗口内组件配置 MQTT 数据绑定、单位和计算公式。

---

## 📋 目录

- [组件类型](#组件类型)
- [MQTT 数据绑定](#mqtt-数据绑定)
- [单位和计算公式](#单位和计算公式)
- [配置持久化](#配置持久化)
- [使用示例](#使用示例)
- [故障排除](#故障排除)

---

## 组件类型

### 动态组件（支持 MQTT 绑定）

动态组件可以显示实时变化的数据，支持 MQTT 数据绑定：

| 组件类型                 | 说明         | 支持功能                         |
| ------------------------ | ------------ | -------------------------------- |
| **DataBar**              | 数据条       | MQTT 绑定、单位、公式、单/双模式 |
| **DataRing**             | 环形图       | MQTT 绑定、单位、公式            |
| **DataNumber**           | 数字显示     | MQTT 绑定                        |
| **StatusIndicator**      | 状态指示灯   | MQTT 绑定（仅布尔值）            |
| **MultiStatusIndicator** | 多状态指示器 | MQTT 绑定                        |

### 静态组件

静态组件仅显示固定内容，不支持 MQTT 绑定：

| 组件类型     | 说明     |
| ------------ | -------- |
| **DataText** | 文本标签 |

---

## MQTT 数据绑定

### 绑定步骤

1. **打开绑定菜单**
   - 进入 HUD 编辑模式（`Ctrl+E`）
   - 右键点击组件
   - 选择"绑定 MQTT 数据"

2. **选择数据源**
   - 在弹出的列表中搜索数据点
   - 点击选择需要的 MQTT 数据
   - 确认绑定

3. **自动更新标签**
   - 绑定后组件标签自动更新为 MQTT 数据的中文名称
   - 例如：选择"🔴 红队分数"，标签自动改为"红队分数"

### 可用的 MQTT 数据

系统提供 **200+ MQTT 数据点**（取决于机器人数量），基于 **RoboMaster 2026 协议 V1.0.0**：

#### 📊 游戏状态（GameStatus）

```
- 比赛阶段 (gameStatus.currentStage)
- 当前回合 (gameStatus.currentRound)
- 总回合数 (gameStatus.totalRounds)
- 红队分数 (gameStatus.redScore)
- 蓝队分数 (gameStatus.blueScore)
- 阶段倒计时 (gameStatus.stageCountdownSec)
- 阶段已用时间 (gameStatus.stageElapsedSec)
- 比赛暂停 (gameStatus.isPaused)
```

#### 🏰 全局单位状态（GlobalUnitStatus）

```
- 基地血量 (globalUnitStatus.baseHealth)
- 基地状态 (globalUnitStatus.baseStatus)
- 基地护盾 (globalUnitStatus.baseShield)
- 前哨站血量 (globalUnitStatus.outpostHealth)
- 前哨站状态 (globalUnitStatus.outpostStatus)
- 红队总伤害 (globalUnitStatus.totalDamageRed)
- 蓝队总伤害 (globalUnitStatus.totalDamageBlue)
```

#### 💰 后勤状态（GlobalLogisticsStatus）

```
- 剩余经济 (logisticsStatus.remainingEconomy)
- 累计获得经济 (logisticsStatus.totalEconomyObtained)
- 科技等级 (logisticsStatus.techLevel)
- 加密等级 (logisticsStatus.encryptionLevel)
```

#### 🔴🔵 机器人数据（完整版）

每个机器人有 **19 个基础数据点**：

```
基础属性：
- 血量 (robot.red.1.currentHealth)
- 最大血量 (robot.red.1.maxHealth)
- 枪口热量 (robot.red.1.currentHeat)
- 最大热量 (robot.red.1.maxHeat) [新增]
- 底盘功率 (robot.red.1.currentChassisEnergy)
- 最大底盘能量 (robot.red.1.maxChassisEnergy) [新增]
- 缓冲能量 (robot.red.1.currentBufferEnergy)
- 最大缓冲能量 (robot.red.1.maxBufferEnergy) [新增]
- 剩余弹药 (robot.red.1.remainingAmmo)
- 等级 (robot.red.1.level)
- 经验值 (robot.red.1.currentExperience)
- 机器人类型 (robot.red.1.robotType) [新增]
- 脱战状态 (robot.red.1.isOutOfCombat) [新增]

位置信息：
- X坐标 (robot.red.1.x)
- Y坐标 (robot.red.1.y)
- Z坐标 (robot.red.1.z) [新增]
- 朝向 (robot.red.1.yaw)

状态信息：
- 存活状态 (robot.red.1.isAlive)
- 待复活状态 (robot.red.1.isPendingRespawn) [新增]
```

#### 💔 机器人受伤统计（RobotInjuryStat）[新增]

每个机器人有 **5 个受伤统计数据**：

```
- 累计受伤 (injuryStats.1.totalDamage)
- 撞击伤害 (injuryStats.1.collisionDamage)
- 17mm伤害 (injuryStats.1.smallProjectileDamage)
- 42mm伤害 (injuryStats.1.largeProjectileDamage)
- 击杀者ID (injuryStats.1.killerId)
```

#### ⏱️ 机器人复活状态（RobotRespawnStatus）[新增]

每个机器人有 **5 个复活相关数据**：

```
- 待复活 (respawnStatus.1.isPendingRespawn)
- 复活进度 (respawnStatus.1.currentRespawnProgress)
- 复活总进度 (respawnStatus.1.totalRespawnProgress)
- 可免费复活 (respawnStatus.1.canFreeRespawn)
- 付费复活金币 (respawnStatus.1.goldCostForRespawn)
```

#### 🔧 机器人模块状态（RobotModuleStatus）[新增]

每个机器人有 **6 个模块状态数据**：

```
- 电源模块 (robot.red.1.moduleStatus.powerManager)
- 17mm发射 (robot.red.1.moduleStatus.smallShooter)
- 42mm发射 (robot.red.1.moduleStatus.bigShooter)
- 图传模块 (robot.red.1.moduleStatus.videoTransmission)
- 装甲模块 (robot.red.1.moduleStatus.armor)
- 主控状态 (robot.red.1.moduleStatus.mainController)
```

#### 🤖 哨兵状态（SentinelStatusSync）

```
- 哨兵姿态 (sentinelStatus.postureId) [1进攻/2防御/3移动]
- 哨兵弱化状态 (sentinelStatus.isWeakened)
```

#### 🎯 能量机关状态（RuneStatusSync）

```
- 能量机关状态 (runeStatus.runeStatus)
- 已激活臂数 (runeStatus.activatedArms)
- 平均环数 (runeStatus.averageRings)
```

#### ✈️ 空中支援状态（AirSupportStatusSync）

```
- 空中支援状态 (airSupportStatus.airsupportStatus)
- 空中支援剩余时间 (airSupportStatus.leftTime)
- 空中支援花费 (airSupportStatus.costCoins)
```

#### ✨ Buff状态（Buff）

```
- Buff剩余时间 (activeBuffs[0].buffLeftTime)
- Buff类型信息动态显示
```

#### ⚠️ 判罚信息（PenaltyInfo）

```
- 判罚类型 (penaltyInfo.penaltyType)
- 判罚剩余时间 (penaltyInfo.penaltyLeftTime)
```

#### 📡 雷达检测（RaderInfoToClient）

```
- 雷达目标ID (radarDetections[0].targetRobotId)
- 雷达X坐标 (radarDetections[0].x)
- 雷达Y坐标 (radarDetections[0].y)
```

#### 📈 统计数据（Stats）

```
- 总击杀数 (stats.totalKills)
- 死亡数 (stats.deaths)
- 经济总和 (stats.economySum)
- 平均等级 (stats.avgLevel)
```

#### 🎯 雷达检测

```
- 检测目标数 (radarDetections.length)
- 目标坐标 (radarDetections[0].x)
```

---

## 单位和计算公式

### 适用组件

仅 **DataBar（数据条）** 和 **DataRing（环形图）** 支持单位和计算公式配置。

### 配置步骤

1. **打开配置菜单**
   - 进入 HUD 编辑模式
   - 右键点击数据条或环形图组件
   - 选择"绑定 MQTT 数据" → "配置单位和公式"

2. **设置显示单位**（可选）

   ```
   输入框：°C, m/s, %, 分, J 等
   效果：显示在数值后面
   ```

3. **设置计算公式**

   ```
   公式格式：JavaScript 表达式，使用 value 表示原始数据

   示例：
   - value * 100      （转百分比）
   - value / 1000     （千米转米）
   - value * 9/5 + 32 （摄氏度转华氏度）
   - Math.round(value)（四舍五入）
   - value.toFixed(2) （保留两位小数）
   ```

### 数据处理流程

```
MQTT 原始数据 → 计算公式 → 显示值 + 单位
```

**示例**：

```
原始数据：25
公式：value * 100
单位：°C
最终显示：2500°C
```

### 安全性说明

- 公式使用 `Function` 构造器执行，符合 CSP（内容安全策略）
- 不支持 `eval()`，避免安全风险
- 仅支持标准 JavaScript 数学运算

---

## 配置持久化

### 自动保存机制

1. **保存时机**
   - 退出 HUD 编辑模式（`Ctrl+E`）时自动保存
   - 所有组件配置立即写入 XML 文件

2. **保存内容**
   - 组件位置和尺寸
   - 组件属性（label、color、value 等）
   - MQTT 数据绑定路径
   - 显示单位
   - 计算公式
   - 自定义名称

3. **配置文件位置**
   ```
   resources/HUDPanel/CustomPanel-{timestamp}.xml
   ```

### XML 配置格式

```xml
<widgets>
  <widget
    id="widget-1764596562630"
    styleId="data-bar-basic"
    x="50"
    y="50"
    width="200"
    height="50"
    zIndex="0"
    mqttBinding="gameStatus.redScore"
    unit="分"
    formula="value"
  >
    <props>
      <label>红队分数</label>
      <color>#ef4444</color>
      <value>0</value>
      <max>100</max>
      <showValue>true</showValue>
    </props>
  </widget>
</widgets>
```

### 加载机制

应用启动时自动：

1. 扫描 `resources/HUDPanel/` 目录
2. 解析所有 XML 文件
3. 加载 `<widgets>` 节点配置
4. 初始化组件并应用 MQTT 绑定

---

## 使用示例

### 示例 1：显示红队分数

```
1. 添加数据条组件
2. 右键 → 绑定 MQTT 数据
3. 选择"🔴 红队分数" (gameStatus.redScore)
4. 标签自动改为"红队分数"
5. 退出编辑模式保存
```

### 示例 2：显示百分比能量

```
1. 添加数据条组件
2. 右键 → 绑定 MQTT 数据 → 选择缓冲能量
3. 右键 → 配置单位和公式
4. 单位输入：%
5. 公式输入：value / 60 * 100
   （假设最大能量为 60J）
6. 确定并保存
7. 显示效果：83%
```

### 示例 3：温度监控（带单位转换）

```
1. 添加数字显示组件
2. 绑定温度传感器数据
3. 配置公式：value * 9/5 + 32
4. 设置单位：°F
5. 效果：77°F（原始 25°C）
```

### 示例 4：双能量条（超电模式）

```
1. 添加"双段能量条"样式
2. 绑定实际能量到 value
3. 绑定缓冲能量到 bufferValue
4. 自动显示青色（缓冲）+ 橙色（实际）
5. 无需公式，直接显示数值
```

### 示例 5：状态指示灯

```
1. 添加单状态指示器
2. 绑定布尔类型 MQTT 数据（如 isAlive）
3. 自动转换为开/关状态
4. 激活时发光，未激活时暗淡
```

---

## 故障排除

### Q: 绑定 MQTT 后组件不更新？

**A**: 检查以下几点：

1. MQTT 服务是否已连接（查看状态栏）
2. 数据路径是否正确（在控制台查看错误）
3. 尝试切换到其他数据源测试
4. 重新进入/退出编辑模式刷新

### Q: 公式计算错误？

**A**:

1. 检查公式语法是否正确
2. 使用 `console.log` 查看错误信息（F12 开发者工具）
3. 确保使用 `value` 作为变量名
4. 避免使用不安全的函数（如 `eval`）
5. 测试示例：`value * 2 + 10`

### Q: 配置没有保存？

**A**:

1. 确保退出编辑模式（`Ctrl+E`）
2. 查看控制台是否有保存错误
3. 检查 XML 文件权限
4. 重启应用重新加载配置

### Q: 状态指示器不响应？

**A**:

1. 确认绑定的是布尔类型数据
2. 非布尔值会自动转换（0 = false, 其他 = true）
3. 检查 MQTT 数据是否实时更新

### Q: 组件标签没有自动更新？

**A**:

1. 确保选择的是完整的 MQTT 选项（带中文名称）
2. 重新绑定数据
3. 手动修改标签（右键 → 重命名显示名称）

---

## 最佳实践

### 1. 命名规范

- 使用有意义的标签名称
- 区分相似数据（如红队/蓝队）
- 添加单位提高可读性

### 2. 公式设计

- 保持公式简单易懂
- 添加注释说明（在配置时记录）
- 测试边界情况（0、负数、最大值）

### 3. 布局组织

- 相关组件靠近放置
- 使用网格对齐（10px 吸附）
- 避免重叠遮挡

### 4. 性能优化

- 避免过多组件（建议 < 20 个/窗口）
- 复杂公式可能影响性能
- 定期清理未使用的组件

---

## 进阶技巧

### 1. 条件显示

使用公式实现条件值：

```javascript
value > 50 ? value : 0 // 大于 50 才显示
```

### 2. 组合计算

结合多个数据点（需要自定义实现）：

```javascript
// 示例：血量百分比
;(currentHealth / maxHealth) * 100
```

### 3. 阈值警告

配合颜色属性：

```
- value < 30: 红色警告
- 30 <= value < 70: 黄色提示
- value >= 70: 绿色正常
```

### 4. 自定义格式化

```javascript
value.toFixed(2) // 两位小数
Math.floor(value) // 向下取整
Math.ceil(value) // 向上取整
Math.round(value * 10) / 10 // 保留一位小数
```

---

## 相关文档

- [HUD 面板系统指南](./PANEL_WIDGET_SYSTEM_GUIDE.md)
- [组件右键菜单功能说明](./WIDGET_CONTEXT_MENU_GUIDE.md)
- [MQTT 协议更新指南](./MQTT_PROTOCOL_UPDATE_GUIDE.md)

---

**💡 提示**：所有配置都会自动保存到 XML 文件，下次启动应用时自动加载。建议定期备份 `resources/HUDPanel/` 目录！

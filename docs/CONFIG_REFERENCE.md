# ⚙️ 配置文件说明

> 本文档详细介绍 SharkClient 所有配置文件的格式和使用方法

## 目录

- [配置文件总览](#配置文件总览)
- [机器人配置](#机器人配置)
- [HUD 面板配置](#hud-面板配置)
- [自定义数据配置](#自定义数据配置)
- [绘图预设配置](#绘图预设配置)
- [地图配置](#地图配置)
- [车辆物理配置](#车辆物理配置)
- [Dashboard 配置](#dashboard-配置)
- [应用设置](#应用设置)

---

## 配置文件总览

| 文件路径 | 格式 | 用途 |
|----------|------|------|
| `resources/RoboSelect.yaml` | YAML | 机器人选择列表 |
| `resources/RobotConfig.yaml` | YAML | 机器人配置映射 |
| `resources/MessageMQTTConfig.yaml` | YAML | MQTT 消息配置 |
| `resources/HUDPanel/*.xml` | XML | HUD 面板模板 |
| `resources/CustomByteBlockConfigs/*.proto` | Protobuf | 自定义数据协议 |
| `resources/CustomByteBlockConfigs/*.xml` | XML | 自定义数据配置 |
| `resources/CustomData/Settings.xml` | XML | 数据类型定义 |
| `resources/CustomElement/**/*.xml` | XML | 绘图预设模板 |
| `resources/MapConfig/*.xml` | XML | 地图边界配置 |
| `resources/VehiclePhysics/*.xml` | XML | 车辆物理参数 |
| `resources/DashboardConfig/*.json` | JSON | Dashboard 布局配置 |
| `userData/settings.json` | JSON | 应用设置（运行时） |

---

## 机器人配置

### RoboSelect.yaml

**路径**: `resources/RoboSelect.yaml`

**用途**: 定义机器人选择下拉列表的选项。

**格式**:
```yaml
- 红方1号英雄
- 蓝方1号英雄
- 红方3号步兵
- 蓝方3号步兵
- 红方4号步兵
- 蓝方4号步兵
- 红方2号工程
- 蓝方2号工程
- 红方6号无人机
- 蓝方6号无人机
- 红方7号哨兵
- 蓝方7号哨兵
- 红方雷达站
- 蓝方雷达站
```

### RobotConfig.yaml

**路径**: `resources/RobotConfig.yaml`

**用途**: 
1. 定义车辆类型到自定义数据协议的映射
2. 定义机器人名称到唯一 ID 的映射

**格式**:
```yaml
# 车辆类型配置
robotTypes:
  hero:
    customDataProto: 'resources/CustomByteBlockConfigs/hero.proto'
  infantry:
    customDataProto: 'resources/CustomByteBlockConfigs/infantry.proto'
  engineer:
    customDataProto: 'resources/CustomByteBlockConfigs/engineer.proto'
  sentry:
    customDataProto: 'resources/CustomByteBlockConfigs/sentry.proto'
  drone:
    customDataProto: 'resources/CustomByteBlockConfigs/drone.proto'
  balance:
    customDataProto: 'resources/CustomByteBlockConfigs/balance.proto'
  radar:
    customDataProto: 'resources/CustomByteBlockConfigs/radar.proto'

# 机器人名称到属性的映射
# ID 规则：红队 1-99，蓝队 101-199
robotMappings:
  '红方1号英雄': 
    type: 'hero'
    team: 'red'
    number: 1
    id: 1
  '蓝方1号英雄':
    type: 'hero'
    team: 'blue'
    number: 1
    id: 101
  # ... 其他机器人
```

**字段说明**:

| 字段 | 类型 | 说明 |
|------|------|------|
| `type` | string | 车辆类型（hero/infantry/engineer 等） |
| `team` | string | 队伍（red/blue） |
| `number` | number | 队内编号 |
| `id` | number | 唯一 ID（与服务器协商确定） |
| `customDataProto` | string | 自定义数据协议文件路径 |

---

## HUD 面板配置

### 面板模板格式

**路径**: `resources/HUDPanel/*.xml`

**完整示例**:
```xml
<?xml version="1.0" encoding="UTF-8"?>
<HUDPanel id="vehicle-attitude">
  <!-- 基本信息 -->
  <title>车辆姿态</title>
  <description>显示底盘和云台的实时姿态角度</description>
  
  <!-- 位置配置 -->
  <position>
    <!-- 支持 px、calc() 等 CSS 单位 -->
    <bottom>60px</bottom>
    <left>calc(50% - 90px)</left>
    <!-- 或使用 top/right -->
    <!-- <top>100px</top> -->
    <!-- <right>20px</right> -->
  </position>
  
  <!-- 尺寸配置 -->
  <size>
    <width>180px</width>
    <height>200px</height>
    <minWidth>140px</minWidth>
    <minHeight>160px</minHeight>
    <maxWidth>280px</maxWidth>
    <maxHeight>320px</maxHeight>
  </size>
  
  <!-- 功能选项 -->
  <options>
    <resizable>true</resizable>           <!-- 是否可调整大小 -->
    <defaultTeam>red</defaultTeam>        <!-- 默认队伍颜色 -->
    <hideTitleBar>true</hideTitleBar>     <!-- 是否隐藏标题栏 -->
    <transparent>true</transparent>       <!-- 是否透明背景 -->
    <defaultVisible>true</defaultVisible> <!-- 默认是否可见 -->
    <isSystemPanel>true</isSystemPanel>   <!-- 是否为系统面板（不可删除） -->
  </options>
  
  <!-- 内容组件 -->
  <content>
    <component>VehicleAttitude</component>
    <props>
      <size>130</size>
    </props>
  </content>
  
  <!-- 窗口内组件列表 -->
  <widgets>
    <widget 
      id="widget-001" 
      styleId="data-bar-basic"
      x="10" y="40"
      width="180" height="40"
      mqttBinding="gameStatus.redScore"
      unit="分"
      formula="value"
    >
      <props>
        <label>红队分数</label>
        <color>#ef4444</color>
        <max>100</max>
        <showValue>true</showValue>
      </props>
    </widget>
  </widgets>
</HUDPanel>
```

### 可用组件类型

| component 值 | 对应组件 | 说明 |
|-------------|---------|------|
| `VehicleAttitude` | VehicleAttitude.vue | 车辆姿态指示器 |
| `ModuleStatus` | ModuleStatus.vue | 模块状态徽章 |
| `WeaponStatus` | WeaponStatus.vue | 武器状态 |
| `PitchIndicator` | PitchIndicator.vue | 俯仰角指示器 |
| `MiniMap` | MiniMap.vue | 小地图 |
| `MessageList` | MessageList.vue | 消息列表 |

### Widget 样式 ID

| styleId | 组件 | 说明 |
|---------|------|------|
| `data-bar-basic` | DataBar | 基础数据条 |
| `data-ring-basic` | DataRing | 基础环形图 |
| `data-number-basic` | DataNumber | 数字展示 |
| `data-text-basic` | DataText | 文本标签 |
| `data-waveform-basic` | DataWaveform | 波形图 |
| `status-indicator-basic` | StatusIndicator | 状态指示灯 |
| `multi-status-indicator-basic` | MultiStatusIndicator | 多状态指示器 |

### Widget 通用属性

```xml
<widget 
  id="唯一标识"
  styleId="样式ID"
  x="X坐标" y="Y坐标"
  width="宽度" height="高度"
  mqttBinding="MQTT数据路径"
  unit="显示单位"
  formula="计算公式"
>
  <props>
    <!-- 组件特定属性 -->
  </props>
</widget>
```

### MQTT 绑定路径示例

| 路径 | 数据 |
|------|------|
| `gameStatus.redScore` | 红队比分 |
| `gameStatus.blueScore` | 蓝队比分 |
| `gameStatus.stageCountdownSec` | 阶段倒计时 |
| `redRobotList.0.currentHealth` | 红队第1个机器人血量 |
| `globalUnitStatus.baseHealth` | 基地血量 |

---

## 自定义数据配置

### Settings.xml (数据类型定义)

**路径**: `resources/CustomData/Settings.xml`

**用途**: 定义自定义数据的类型枚举和字段结构。

```xml
<?xml version="1.0" encoding="UTF-8"?>
<proto_config>
    <!-- 数据类型枚举 -->
    <data_types>
        <data_type key="FLAG" value="0" name="标志位" 
                   description="布尔类型（true/false）"/>
        <data_type key="UINT" value="1" name="无符号整数" 
                   description="无符号整数（0~2^64-1）"/>
        <data_type key="INT8" value="2" name="有符号8位整数" 
                   description="有符号8位整数（-128~127）"/>
        <data_type key="INT16" value="3" name="有符号16位整数"/>
        <data_type key="INT32" value="4" name="有符号32位整数"/>
        <data_type key="STRING" value="5" name="字符串"/>
        <data_type key="FLOAT" value="6" name="浮点型"/>
        <data_type key="BYTES" value="7" name="字节流"/>
    </data_types>

    <!-- 压缩算法 -->
    <compression_algs>
        <compression_alg key="lz4" name="LZ4压缩"/>
        <compression_alg key="zstd" name="Zstd压缩"/>
        <compression_alg key="none" name="无压缩"/>
    </compression_algs>

    <!-- 核心字段定义 -->
    <custom_data_fields>
        <field name="data_id" type="string" required="true" label="数据ID"/>
        <field name="data_name" type="string" required="true" label="数据名称"/>
        <field name="data_type" type="enum" enum_ref="data_types" required="true"/>
        <field name="send_freq" type="float" required="true" label="发送频率"/>
    </custom_data_fields>
</proto_config>
```

### 车辆自定义数据协议

**路径**: `resources/CustomByteBlockConfigs/{vehicle}.proto`

**示例** (infantry.proto):
```protobuf
syntax = "proto3";
package infantry;

message CustomData {
  // 自定义数据字段
  float gimbal_yaw = 1;      // 云台偏航角
  float gimbal_pitch = 2;    // 云台俯仰角
  int32 shooter_heat = 3;    // 枪口热量
  bool auto_aim_enabled = 4; // 自瞄状态
}
```

**对应 XML 配置** (infantry.xml):
```xml
<?xml version="1.0" encoding="UTF-8"?>
<CustomByteBlockConfig vehicle="infantry">
  <fields>
    <field id="gimbal_yaw" type="FLOAT" name="云台偏航角" unit="°"/>
    <field id="gimbal_pitch" type="FLOAT" name="云台俯仰角" unit="°"/>
    <field id="shooter_heat" type="INT32" name="枪口热量"/>
    <field id="auto_aim_enabled" type="FLAG" name="自瞄状态"/>
  </fields>
</CustomByteBlockConfig>
```

---

## 绘图预设配置

### 目录结构

```
resources/CustomElement/
├── Basic/           # 基础图形
│   ├── 边框.xml
│   └── 准星.xml
├── Dynamic/         # 动态组件
│   └── 血量指示器.xml
└── Fix/             # 固定元素
    └── 警告区域.xml
```

### 预设模板格式

```xml
<?xml version="1.0" encoding="UTF-8"?>
<CustomElement name="准星" category="Basic">
  <description>十字准星图形</description>
  
  <graphics>
    <!-- 横线 -->
    <line x1="490" y1="360" x2="510" y2="360" 
          stroke="#00ff00" strokeWidth="2"/>
    <!-- 竖线 -->
    <line x1="500" y1="350" x2="500" y2="370"
          stroke="#00ff00" strokeWidth="2"/>
  </graphics>
  
  <!-- 组属性 -->
  <group>
    <draggable>true</draggable>
    <selectable>true</selectable>
  </group>
</CustomElement>
```

### 支持的图形元素

| 元素 | 属性 |
|------|------|
| `<line>` | x1, y1, x2, y2, stroke, strokeWidth |
| `<rect>` | x, y, width, height, fill, stroke |
| `<circle>` | cx, cy, r, fill, stroke |
| `<text>` | x, y, content, fontSize, fill |
| `<ellipse>` | cx, cy, rx, ry, fill, stroke |

---

## 地图配置

### 地图边界配置

**路径**: `resources/MapConfig/*.xml`

```xml
<?xml version="1.0" encoding="UTF-8"?>
<MapConfig name="Default">
  <boundary>
    <corners>
      <corner x="-14" z="-7.5"/>
      <corner x="14" z="-7.5"/>
      <corner x="14" z="7.5"/>
      <corner x="-14" z="7.5"/>
    </corners>
    <wallHeight>0.5</wallHeight>
    <wallColor>#3b82f6</wallColor>
    <wallOpacity>0.3</wallOpacity>
  </boundary>
  
  <terrain>
    <!-- 地形数据引用 -->
    <dataFile>physics/terrain_data.json</dataFile>
  </terrain>
</MapConfig>
```

### 地形数据格式

**路径**: `resources/physics/terrain_data.json`

```json
{
  "data": [[0.0, 0.1, ...], ...],  // 2D 高度数组
  "minX": -14,                      // X 轴最小值
  "minZ": -7.5,                     // Z 轴最小值
  "stepX": 0.1,                     // X 轴步长
  "stepZ": 0.1,                     // Z 轴步长
  "density": 10                     // 采样密度
}
```

---

## 车辆物理配置

**路径**: `resources/VehiclePhysics/*.xml`

```xml
<?xml version="1.0" encoding="UTF-8"?>
<VehiclePhysics type="infantry">
  <!-- 质量和惯性 -->
  <mass>15.0</mass>
  <inertia x="1.0" y="1.5" z="1.0"/>
  
  <!-- 尺寸 -->
  <dimensions>
    <width>0.4</width>
    <height>0.3</height>
    <length>0.5</length>
  </dimensions>
  
  <!-- 运动参数 -->
  <motion>
    <maxSpeed>3.0</maxSpeed>
    <acceleration>5.0</acceleration>
    <turnRate>180</turnRate>
  </motion>
  
  <!-- 轮子配置 -->
  <wheels>
    <wheel position="front-left" radius="0.08"/>
    <wheel position="front-right" radius="0.08"/>
    <wheel position="rear-left" radius="0.08"/>
    <wheel position="rear-right" radius="0.08"/>
  </wheels>
</VehiclePhysics>
```

---

## Dashboard 配置

### 布局配置

**路径**: `resources/DashboardConfig/*.json`

**用途**: 保存完整的 Dashboard 界面布局，包括面板位置和组件配置。

```json
{
  "name": "比赛布局",
  "version": "1.0",
  "createdAt": "2024-12-05T10:00:00Z",
  "modifiedAt": "2024-12-05T12:00:00Z",
  
  "panels": {
    "vehicle-attitude": {
      "visible": true,
      "position": { "x": 100, "y": 500 },
      "size": { "width": 180, "height": 200 }
    },
    "module-status": {
      "visible": true,
      "position": { "x": 20, "y": 20 }
    }
  },
  
  "zoom": 1.5,
  "showCrosshair": true,
  "crosshairPreset": "default"
}
```

---

## 应用设置

### 运行时设置

**路径**: `{userData}/settings.json`

**注意**: `userData` 路径因操作系统而异：
- Windows: `%APPDATA%/SharkClient/`
- macOS: `~/Library/Application Support/SharkClient/`
- Linux: `~/.config/SharkClient/`

```json
{
  "pythonProjectPath": "/path/to/SharkVisionLiteServer",
  "boundaryCorners": [
    { "x": -14, "y": -7.5 },
    { "x": 14, "y": -7.5 },
    { "x": 14, "y": 7.5 },
    { "x": -14, "y": 7.5 }
  ],
  "crosshairPresets": [
    {
      "name": "默认",
      "config": {
        "style": "cross",
        "color": "#00ff0d",
        "size": 12
      }
    }
  ],
  "lastSelectedRobot": "红方3号步兵",
  "enableF11Fullscreen": true
}
```

### 设置字段说明

| 字段 | 类型 | 说明 |
|------|------|------|
| `pythonProjectPath` | string | Python 检测服务项目路径 |
| `boundaryCorners` | array | 地图边界角点坐标 |
| `crosshairPresets` | array | 准星预设列表 |
| `lastSelectedRobot` | string | 上次选择的机器人 |
| `enableF11Fullscreen` | boolean | 是否启用 F11 全屏 |

---

## 配置文件加载顺序

1. **应用启动**
   - 加载 `RoboSelect.yaml` → 填充机器人选择列表
   - 加载 `RobotConfig.yaml` → 建立 ID 映射
   - 加载 `settings.json` → 恢复用户设置

2. **进入 Dashboard**
   - 加载 `HUDPanel/*.xml` → 初始化 HUD 面板
   - 加载 `CustomElement/**/*.xml` → 准备绘图预设

3. **进入 3D 地图**
   - 加载 `MapConfig/*.xml` → 边界配置
   - 加载 `VehiclePhysics/*.xml` → 车辆物理参数
   - 预加载 `models/map/*.glb` → 3D 模型

4. **连接 MQTT**
   - 加载 `CustomByteBlockConfigs/*.proto` → 自定义数据协议
   - 根据机器人类型加载对应协议

---

## 配置文件编辑建议

### 推荐使用 VS Code 编辑

安装以下扩展获得更好的编辑体验：
- **YAML** (Red Hat) - YAML 语法高亮
- **XML Tools** - XML 格式化和验证
- **Protobuf** - Proto 文件支持

### 配置修改后

1. **YAML/XML 配置**: 重启应用生效
2. **HUD 面板**: 通过 UI 编辑会自动保存
3. **settings.json**: 通过 UI 修改会自动保存

### 备份建议

定期备份以下目录：
- `resources/HUDPanel/` - HUD 配置
- `resources/DashboardConfig/` - 布局配置
- `userData/settings.json` - 用户设置

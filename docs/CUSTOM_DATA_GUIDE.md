# 自定义数据块配置使用指南

## 功能概述

自定义数据块配置页面允许你配置 MQTT 传输的自定义数据，使用 Protocol Buffers 序列化和 LZ4 压缩，精确计算实际占用体积（总限制 150 字节）。

## 技术实现

### 1. Protocol Buffers 序列化

使用 `protobufjs` 库动态定义消息结构：

```typescript
// CustomDataBlock 消息定义
{
  data_id: string,
  data_name: string,
  data_desc: string,
  data_type: uint32,
  send_freq: float,
  timestamp: uint64,
  device_id: string,
  value: oneof {
    flag_value,    // bool
    uint_value,    // uint64
    int8_value,    // sint32
    int16_value,   // sint32
    int32_value,   // sint32
    string_value,  // string
    float_value,   // float
    bytes_value    // bytes
  }
}
```

### 2. LZ4 压缩

序列化后的二进制数据通过 `lz4js` 库压缩：

```typescript
const buffer = CustomDataCollection.encode(message).finish()
const compressed = lz4.compress(buffer)
```

### 3. 实时计算

每次添加、删除或修改数据块时，自动触发：

1. 将所有数据块转换为 Protobuf 消息格式
2. 序列化为二进制 Buffer
3. LZ4 压缩
4. 计算压缩率和剩余空间

## 支持的数据类型

| 类型           | 枚举值 | Protobuf 字段         | 说明                 |
| -------------- | ------ | --------------------- | -------------------- |
| 标志位         | 0      | flag_value (bool)     | 布尔类型 true/false  |
| 无符号整数     | 1      | uint_value (uint64)   | 0 ~ 2^64-1           |
| 有符号8位整数  | 2      | int8_value (sint32)   | -128 ~ 127           |
| 有符号16位整数 | 3      | int16_value (sint32)  | -32768 ~ 32767       |
| 有符号32位整数 | 4      | int32_value (sint32)  | -2^31 ~ 2^31-1       |
| 字符串         | 5      | string_value (string) | UTF-8 编码字符串     |
| 浮点型         | 6      | float_value (float)   | 32位浮点数           |
| 字节流         | 7      | bytes_value (bytes)   | 二进制数据（Base64） |

## 使用示例

### 示例 1：温度传感器数据

```json
{
  "dataId": "temp_sensor_01",
  "dataName": "温度传感器",
  "dataDesc": "机械臂关节温度",
  "dataType": 6, // FLOAT
  "sendFreq": 10, // 10 Hz
  "deviceId": "arm_joint_1",
  "value": 45.2
}
```

**预估大小**：

- Protobuf 序列化：~40 字节
- LZ4 压缩后：~25 字节

### 示例 2：多个数据块组合

```json
[
  {
    "dataId": "status_flag",
    "dataName": "运行状态",
    "dataType": 0, // FLAG
    "value": true
  },
  {
    "dataId": "battery_voltage",
    "dataName": "电池电压",
    "dataType": 6, // FLOAT
    "value": 24.5
  },
  {
    "dataId": "error_code",
    "dataName": "错误代码",
    "dataType": 4, // INT32
    "value": 0
  }
]
```

**实际压缩结果**（3个数据块）：

- Protobuf 序列化：~85 字节
- LZ4 压缩后：~52 字节
- 压缩率：61.2%

## 压缩效果分析

### 压缩率影响因素

1. **数据重复性**：
   - 高重复（如多个相同类型字段）：30-50% 压缩率
   - 普通数据：50-70% 压缩率
   - 低重复数据：70-90% 压缩率

2. **字符串长度**：
   - 短字符串（<10字符）：压缩效果较差
   - 长字符串（>50字符）：压缩效果显著

3. **数据块数量**：
   - 单个数据块：压缩效果有限
   - 多个数据块：压缩效果更好（结构重复）

### 优化建议

1. **合并相似字段**：使用更少的数据块承载更多信息
2. **避免过长字符串**：使用编码或缩写
3. **选择合适类型**：INT8 比 INT32 节省空间
4. **批量传输**：多个数据块一起压缩效果更好

## API 说明

### 前端 API

```typescript
// 加载已保存的配置
const blocks = await window.api.getCustomDataBlocks()

// 保存配置
await window.api.saveCustomDataBlocks(dataBlocks)
```

### 主进程 IPC

```typescript
// 获取自定义数据块
ipcMain.handle('get-custom-data-blocks', () => {
  const settings = readSettings()
  return settings.customDataBlocks || []
})

// 保存自定义数据块
ipcMain.handle('save-custom-data-blocks', (_event, blocks) => {
  const settings = readSettings()
  settings.customDataBlocks = blocks
  writeSettings(settings)
  return { success: true }
})
```

## 故障排查

### 问题 1：压缩计算失败

**错误信息**：`Protobuf 验证失败`

**解决方案**：

- 检查数据类型是否正确
- 确保必填字段都有值
- 验证值的范围（如 INT8 不能超过 127）

### 问题 2：压缩率异常

**症状**：压缩后比原始数据还大

**原因**：数据量太小（<50字节），LZ4 压缩开销较大

**解决方案**：添加更多数据块或接受较低压缩率

### 问题 3：超出 150 字节限制

**解决方案**：

1. 减少数据块数量
2. 使用更小的数据类型（INT8 代替 INT32）
3. 缩短字符串长度
4. 移除可选的 `dataDesc` 字段

## 注意事项

1. **自动保存**：所有修改自动保存到 `settings.json`
2. **实时计算**：压缩计算在浏览器端完成，不影响性能
3. **降级处理**：如果 Protobuf 加载失败，自动使用估算值
4. **空间限制**：超过 150 字节后无法添加新数据块

## 相关文件

- **Proto 定义**：`resources/CustomData/CustomDataBlock.proto`
- **配置模板**：`resources/CustomData/Settings.xml`
- **主进程 IPC**：`src/main/index.ts` (行 752-762)
- **前端组件**：`src/renderer/src/views/CustomDataConfig.vue`

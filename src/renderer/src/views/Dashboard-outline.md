# Dashboard.vue 大纲说明

## TS部分

### 功能概述
Dashboard.vue 是 SharkClient 应用的主界面组件，负责视频流显示、目标检测、机器人状态监控、设置管理等核心功能。集成了 WebRTC 视频流、AI 检测、MQTT 通信、UDP 图传等多种技术栈。

### 类型/变量/函数 + 对应行数

#### 导入语句 (1-6)
- `ref, onMounted, onUnmounted, computed, onActivated, onDeactivated, inject, watch` - Vue 3 组合式 API
- `HudPanel, DetectionOverlay, CrosshairSettings, CustomSelect, AmmoPurchaseMenu` - 子组件
- `smartEncodeCanvasToJpeg, isWebCodecsSupported, benchmarkEncoding` - GPU 编码工具

#### 常量定义 (8-15)
- `DETECTION_WS_URL` - 检测 WebSocket URL
- `VIDEO_CONSTRAINTS` - 视频约束配置
- `MAX_MUZZLE_HEAT` - 枪口热量上限
- `RING_RADIUS` - 环形半径
- `HEAT_SIMULATION_INTERVAL` - 热量模拟间隔

#### 类型定义 (17-22)
- `VideoSource` - 视频源类型 ('camera' | 'file' | 'udp')
- `TabType` - 标签页类型 ('video' | 'network' | 'robot' | 'display')
- `DetectionServerStatus` - 检测服务器状态
- `TeamType` - 队伍类型
- `CommMode` - 通信模式 ('websocket' | 'pipe')

#### UI 状态管理 (25-32)
- `isSettingsVisible` - 设置菜单可见性
- `isCrosshairSettingsVisible` - 准星设置可见性
- `isAmmoPurchaseVisible` - 弹丸购买菜单可见性
- `exchangeableAmmo` - 可兑换弹量
- `activeTab` - 当前活动标签页
- `isHudInteractive` - HUD 交互模式

#### 注入状态 (34-40)
- `statusBarMethods` - 状态栏方法注入
- `updateRobotStatus` - 机器人状态更新方法注入

#### 网络配置 (43-49)
- `ipAddress` - IP 地址
- `serialPort` - 串口配置

#### UDP 图传配置 (51-59)
- `udpConfig` - UDP 配置对象
- `udpStreamStatus` - UDP 流状态
- `udpStats` - UDP 统计信息

#### MQTT 配置 (61-77)
- `mqttConfig` - MQTT 配置
- `mqttStatus` - MQTT 连接状态
- `mqttMessages` - MQTT 消息历史
- `maxMqttMessages` - 最大消息数量
- `mqttStats` - MQTT 统计

#### 本地 MQTT Broker (79-82)
- `useLocalBroker` - 是否使用本地 Broker
- `localBrokerPort` - 本地 Broker 端口
- `localBrokerStatus` - 本地 Broker 状态

#### 性能优化 (84-86)
- `enableSimulation` - 启用模拟开关

#### 机器人配置 (88-95)
- `robotTypes` - 机器人类型列表
- `selectedRobot` - 选中的机器人
- `robotConfig` - 机器人配置
- `currentRobotConfig` - 当前机器人配置
- `currentLevelConfig` - 当前等级配置

#### 准星配置 (97-109)
- `crosshairConfig` - 准星配置对象

#### 性能预设 (111-135)
- `performancePreset` - 当前性能预设
- `PRESETS` - 预设配置映射

#### 检测参数配置 (137-143)
- `detectionConfig` - 检测配置

#### 编码配置 (145-149)
- `encodeConfig` - 编码配置
- `encodingMethod` - 编码方式
- `gpuSupported` - GPU 支持状态

#### 通信模式 (151-154)
- `commMode` - 通信模式
- `pipeConnected` - Pipe 连接状态
- `pipeServerStatus` - Pipe 服务器状态

#### 视频状态 (156-162)
- `videoEl` - 视频元素引用
- `tabsContentEl` - 标签页内容容器
- `videoStatus` - 视频状态文本
- `cameraStatus` - 摄像头状态
- `videoSource` - 视频源
- `videoFilePath` - 视频文件路径
- `cameraDevices` - 摄像头设备列表
- `selectedCameraId` - 选中的摄像头 ID
- `isConnecting` - 连接状态
- `wasConnected` - 之前连接状态

#### WebRTC 分发状态 (164-169)
- `localStream` - 本地媒体流
- `webrtcDistributeEnabled` - WebRTC 分发启用状态
- `webrtcSignalingStatus` - 信令服务器状态
- `webrtcSignalingAddress` - 信令服务器地址
- `webrtcConnectedClients` - 已连接客户端数
- `rtcPeerConnections` - WebRTC 对等连接映射

#### 目标检测相关 (171-185)
- `detectionEnabled` - 检测启用状态
- `detections` - 检测结果数组
- `videoSize` - 视频尺寸
- `detectionFrameSize` - 检测帧尺寸
- `detectionServerStatus` - 检测服务器状态
- `detectionFrameId` - 检测帧请求 ID
- `detectionWebSocket` - 检测 WebSocket 连接
- `wsReconnectTimer` - WebSocket 重连定时器
- `isProcessingFrame` - 帧处理状态
- `configCache` - 配置缓存
- `detectionStats` - 检测性能统计
- `frameCount` - 帧计数
- `fpsStartTime` - FPS 开始时间

#### 枪口热量模拟 (187-191)
- `muzzleHeat` - 枪口热量
- `heatTimer` - 热量定时器
- `simulationTimer` - 状态模拟定时器

#### 本车状态信息 (193-201)
- `robotHealth` - 机器人血量
- `robotMaxHealth` - 最大血量
- `robotLevel` - 机器人等级
- `remainingAmmo` - 剩余弹药
- `maxAmmo` - 最大弹药
- `currentPower` - 当前功率
- `capacitorEnergy` - 超电能量
- `maxCapacitorEnergy` - 最大超电能量
- `bufferEnergy` - 缓冲能量
- `maxBufferEnergy` - 最大缓冲能量

#### 函数定义

##### 机器人配置相关 (203-235)
- `loadRobotConfigByName` (203-217) - 根据名称加载机器人配置
- `applyRobotLevelConfig` (219-235) - 应用等级配置

##### 同步状态 (237-242)
- `syncToGlobalRobotStatus` (237-242) - 同步到全局状态

##### 监听变化 (244-249)
- `watch(selectedRobot, ...)` (244-249) - 监听机器人选择变化

##### 视频文件处理 (251-279)
- `handleBrowseVideoFile` (251-259) - 浏览选择视频文件

##### 编码性能测试 (261-295)
- `runEncodingBenchmark` (261-295) - 运行编码性能测试

##### Pipe 服务器管理 (297-320)
- `startPipeServer` (297-320) - 启动 Pipe 服务器
- `stopPipeServer` (322-332) - 停止 Pipe 服务器

##### Named Pipe 通信 (334-349)
- `connectPipe` (334-349) - 连接到 Named Pipe
- `disconnectPipe` (351-359) - 断开 Named Pipe 连接

##### Pipe 检测处理 (361-418)
- `captureAndDetectViaPipe` (361-418) - 通过 Pipe 捕获并检测

##### 性能预设应用 (420-430)
- `applyPreset` (420-430) - 应用性能预设

##### 检测控制 (432-447)
- `toggleDetection` (432-437) - 切换检测功能
- `stopDetection` (439-447) - 停止检测

##### 检测服务管理 (449-474)
- `startDetection` (449-474) - 启动检测服务

##### 检测循环 (476-489)
- `startDetectionLoop` (476-489) - 启动检测循环

##### WebSocket 检测 (491-548)
- `captureAndDetect` (491-548) - 捕获并通过 WebSocket 发送检测

##### 摄像头设备管理 (550-562)
- `loadCameraDevices` (550-562) - 加载摄像头设备

##### 状态模拟 (564-591)
- `startStatusSimulation` (564-591) - 启动状态模拟
- `stopStatusSimulation` (593-598) - 停止状态模拟

##### 计算属性 (600-651)
- `selectedTeam` (600-605) - 选中的队伍
- `cameraStatusClass` (607-615) - 摄像头状态样式类
- `detectionStatusText` (617-627) - 检测状态文本
- `detectionStatusClass` (629-639) - 检测状态样式类
- `latencyClass` (641-646) - 延迟颜色类
- `commConnected` (648-651) - 通信连接状态

##### 功率计算 (653-693)
- `maxPowerByLevel` (653-656) - 等级最大功率
- `isCapacitorFull` (658-661) - 超电是否充满
- `powerStatus` (663-693) - 功率状态计算

##### 进度条百分比 (695-708)
- `vehiclePowerPercent` (695-698) - 车辆功率百分比
- `chargingPowerPercent` (700-708) - 充电功率百分比
- `boostPowerPercent` (710-713) - 超频功率百分比

##### 血量和弹药百分比 (715-722)
- `healthPercent` (715-718) - 血量百分比
- `ammoPercent` (720-722) - 弹药百分比

##### 热量百分比 (724-727)
- `heatPercent` (724-727) - 热量百分比

##### 环形颜色 (729-737)
- `ringColor` (729-737) - 环形颜色计算

##### 环形周长 (739-740)
- `ringCircumference` (739-740) - 环形周长

##### 热量模拟 (742-755)
- `startHeatSimulation` (742-755) - 启动热量模拟
- `stopHeatSimulation` (757-765) - 停止热量模拟

##### 监听等级变化 (767-770)
- `watch(robotLevel, ...)` (767-770) - 监听等级变化

##### 监听能量变化 (772-775)
- `watch([bufferEnergy, capacitorEnergy], ...)` (772-775) - 监听能量变化

##### WebRTC 控制 (777-785)
- `getMediaStream` (777-785) - 获取媒体流

##### 清理资源 (787-805)
- `cleanup` (787-805) - 清理视频流和资源

##### UDP 图传相关 (807-821)
- `processReceivedFrame` (807-821) - 处理接收到的帧数据

##### UDP 流控制 (823-851)
- `startUdpStream` (823-851) - 启动 UDP 视频流

##### UDP 流停止 (853-881)
- `stopUdpStream` (853-881) - 停止 UDP 视频流

##### MQTT 连接 (883-900)
- `connectMqtt` (883-900) - 连接 MQTT 服务器

##### MQTT 断开 (902-912)
- `disconnectMqtt` (902-912) - 断开 MQTT 连接

##### 本地 Broker 控制 (914-936)
- `startLocalBroker` (914-936) - 启动本地 MQTT Broker

##### 本地 Broker 停止 (938-948)
- `stopLocalBroker` (938-948) - 停止本地 MQTT Broker

##### 本地 Broker 开关 (950-956)
- `toggleLocalBroker` (950-956) - 切换本地 Broker

##### WebCodecs 初始化 (958-987)
- `initVideoDecoder` (958-987) - 初始化视频解码器

##### 帧渲染 (989-1009)
- `renderDecodedFrame` (989-1009) - 渲染解码后的视频帧

##### H.264 解码 (1011-1033)
- `decodeH264Frame` (1011-1033) - H.264 帧解码

##### H.265 解码 (1035-1057)
- `decodeH265Frame` (1035-1057) - H.265 帧解码

##### MJPEG 解码 (1059-1083)
- `decodeMjpegFrame` (1059-1083) - MJPEG 帧解码

##### 视频文件播放 (1085-1113)
- `startVideoFile` (1085-1113) - 启动视频文件播放

##### 视频连接 (1115-1135)
- `connect` (1115-1135) - 连接视频源

##### 摄像头连接 (1137-1157)
- `connectCamera` (1137-1157) - 连接摄像头

##### WebRTC 分发 (1159-1172)
- `startWebRTCDistribution` (1159-1172) - 启动 WebRTC 分发

##### WebRTC 停止 (1174-1187)
- `stopWebRTCDistribution` (1174-1187) - 停止 WebRTC 分发

##### WebRTC 分发切换 (1189-1195)
- `toggleWebRTCDistribution` (1189-1195) - 切换 WebRTC 分发

##### 地址复制 (1197-1207)
- `copySignalingAddress` (1197-1207) - 复制信令地址

##### 键盘事件处理 (1209-1243)
- `handleKeyDown` (1209-1243) - 处理全局快捷键

##### 弹丸购买 (1245-1251)
- `handleAmmoPurchase` (1245-1251) - 处理弹丸购买

##### 应用重载 (1253-1258)
- `handleReload` (1253-1258) - 重新加载应用

##### 下拉框选项 (1260-1270)
- `cameraOptions` (1260-1265) - 摄像头选项
- `robotOptions` (1267-1270) - 机器人选项

##### 生命周期钩子 (1272-1395)
- `onMounted` (1272-1395) - 组件挂载
- `onUnmounted` (1397-1415) - 组件卸载
- `onActivated` (1417-1425) - 组件激活
- `onDeactivated` (1427-1435) - 组件失活

## HTML部分

### 功能概述
Template 部分定义了 Dashboard 组件的用户界面结构，包括视频显示区域、HUD 面板、设置模态框等。

### 功能 + 开始-结束行数

#### 根容器 (2001-2002)
- `dashboard-root` - 主容器，相对定位 (2001-2002)

#### 视频流区域 (2004-2012)
- `video-stream-area` - 视频流显示区域，包含视频元素和检测覆盖层 (2004-2012)

#### 视频元素 (2005-2005)
- `video` - HTML5 视频元素，显示实时视频流 (2005-2005)

#### UDP Canvas (2008-2008)
- `udp-canvas-hidden` - 隐藏的 Canvas，用于 UDP 图传帧渲染 (2008-2008)

#### 检测覆盖层 (2010-2016)
- `DetectionOverlay` - 目标检测结果覆盖层组件 (2010-2016)

#### 视频状态覆盖 (2018-2018)
- `video-status-overlay` - 视频状态文本显示 (2018-2018)

#### 动态准星 (2020-2060)
- `crosshair` - 准星显示，包含热量环和准星形状 (2020-2060)

#### 提示文本 (2062-2062)
- `hint` - 操作提示文本 (2062-2062)

#### HUD 层 (2065-2080)
- `hud-layer` - HUD 界面层，包含状态面板 (2065-2080)

#### 模块状态面板 (2066-2075)
- `HudPanel` - 模块状态显示面板 (2066-2075)

#### 本车状态面板 (2077-2086)
- `HudPanel` - 本车状态显示面板 (2077-2086)

#### HUD 编辑指示器 (2089-2095)
- `hud-edit-indicator` - HUD 编辑模式指示器 (2089-2095)

#### 设置模态框 (2098-2110)
- `modal-backdrop` - 设置菜单模态框背景 (2098-2110)

#### 设置内容 (2111-2115)
- `modal-content settings-modal` - 设置菜单内容容器 (2111-2115)

#### 模态框头部 (2117-2120)
- `settings-header` - 设置菜单头部 (2117-2120)

#### 标签页导航 (2123-2137)
- `tabs-nav` - 标签页导航栏 (2123-2137)

#### 标签页内容 (2140-2142)
- `tabs-content` - 标签页内容区域 (2140-2142)

#### 视频源标签页 (2144-2146)
- `tab-panel` - 视频源设置面板 (2144-2146)

#### 视频源选择器 (2148-2162)
- `video-source-selector` - 视频源选择卡片 (2148-2162)

#### 摄像头设备选择 (2165-2169)
- `panel-section` - 摄像头设备选择区域 (2165-2169)

#### 视频文件路径 (2172-2178)
- `path-input-group` - 文件路径输入组 (2172-2178)

#### 网络标签页 (2181-2183)
- `tab-panel` - 网络设置面板 (2181-2183)

#### 机器人连接 (2185-2191)
- `panel-section` - 机器人连接配置 (2185-2191)

#### UDP 图传设置 (2194-2218)
- `panel-section` - UDP 图传配置 (2194-2218)

#### MQTT 通信 (2221-2223)
- `panel-section` - MQTT 通信设置 (2221-2223)

#### 机器人标签页 (2256-2258)
- `tab-panel` - 机器人设置面板 (2256-2258)

#### 显示标签页 (2261-2263)
- `tab-panel` - 显示设置面板 (2261-2263)

#### 通信模式选择器 (2296-2310)
- `comm-mode-selector` - 通信模式选择 (2296-2310)

#### Pipe 服务器控制 (2313-2319)
- `pipe-server-control` - Pipe 服务器控制面板 (2313-2319)

#### WebRTC 分发 (2322-2324)
- `panel-section` - WebRTC 分发设置 (2322-2324)

#### 性能优化 (2337-2339)
- `panel-section` - 性能优化设置 (2337-2339)

#### AI 检测参数 (2352-2354)
- `panel-section` - AI 检测参数配置 (2352-2354)

#### 图像编码配置 (2377-2379)
- `panel-section` - 图像编码配置 (2377-2379)

#### 设置底部栏 (2382-2392)
- `settings-footer` - 设置菜单底部操作栏 (2382-2392)

#### 准星设置模态框 (2395-2401)
- `modal-backdrop` - 准星设置模态框 (2395-2401)

#### 弹丸购买菜单 (2404-2410)
- `AmmoPurchaseMenu` - 弹丸购买菜单组件 (2404-2410)

## CSS样式

### 用处 + 开始-结束行数

#### 根容器样式 (4001-4005)
- `.dashboard-root` - 主容器样式，相对定位，全屏 (4001-4005)

#### HUD 交互层 (4007-4013)
- `.hud-layer` - HUD 层样式，默认不响应鼠标事件 (4007-4013)

#### HUD 面板样式 (4015-4019)
- `.hud-layer.interactive .hud` - 交互模式下 HUD 面板响应事件 (4015-4019)

#### HUD 编辑指示器 (4021-4040)
- `.hud-edit-indicator` - HUD 编辑模式指示器样式 (4021-4040)

#### 视频流区域 (4042-4047)
- `.video-stream-area` - 视频流显示区域样式 (4042-4047)

#### 视频元素 (4049-4052)
- `.video-stream` - 视频元素样式，覆盖整个容器 (4049-4052)

#### UDP Canvas (4054-4060)
- `.udp-canvas-hidden` - UDP Canvas 隐藏样式 (4054-4060)

#### 视频状态覆盖 (4062-4068)
- `.video-status-overlay` - 视频状态文本样式 (4062-4068)

#### 准星样式 (4070-4075)
- `.crosshair` - 准星容器样式，绝对定位在中心 (4070-4075)

#### 准星环 (4077-4082)
- `.crosshair-ring` - 准星热量环容器 (4077-4082)

#### 环形样式 (4084-4089)
- `.crosshair .ring` - 热量环 SVG 路径样式 (4084-4089)

#### 准星形状 (4091-4094)
- `.crosshair-shape` - 准星形状容器 (4091-4094)

#### 准星线条 (4096-4111)
- `.crosshair .line` - 准星线条基础样式 (4096-4111)

#### 各方向线条 (4113-4138)
- `.crosshair .line-top, .line-bottom, .line-left, .line-right` - 各方向准星线定位 (4113-4138)

#### 中心点 (4140-4145)
- `.crosshair .center-dot` - 准星中心点样式 (4140-4145)

#### 圆形和方形准星 (4147-4157)
- `.crosshair .shape-circle, .shape-square` - 圆形和方形准星样式 (4147-4157)

#### HUD 内部内容 (4159-4164)
- `.small-body` - HUD 小字体样式 (4159-4164)

#### 状态行 (4166-4170)
- `.status-row` - 状态信息行样式 (4166-4170)

#### 状态行细节 (4172-4179)
- `.status-row.status-detail` - 状态细节行样式 (4172-4179)

#### 状态分隔线 (4181-4184)
- `.status-divider` - 状态分隔线样式 (4181-4184)

#### 性能统计文本颜色 (4186-4201)
- `.text-success, .text-info, .text-warning, .text-danger` - 性能统计颜色类 (4186-4201)

#### 本车状态面板 (4203-4208)
- `.robot-status-body` - 机器人状态面板样式 (4203-4208)

#### 状态行布局 (4210-4214)
- `.robot-status-body .status-row` - 状态行布局 (4210-4214)

#### 状态图标 (4216-4222)
- `.robot-status-body .status-icon` - 状态图标样式 (4216-4222)

#### 各类型图标颜色 (4224-4235)
- `.robot-status-body .status-icon` 各类型颜色 (4224-4235)

#### 状态内容 (4237-4240)
- `.robot-status-body .status-content` - 状态内容区域 (4237-4240)

#### 状态头部 (4242-4247)
- `.robot-status-body .status-header` - 状态头部样式 (4242-4247)

#### 状态标签 (4249-4254)
- `.robot-status-body .status-label` - 状态标签样式 (4249-4254)

#### 状态值 (4256-4261)
- `.robot-status-body .status-value` - 状态值样式 (4256-4261)

#### 血量值特殊样式 (4263-4270)
- `.robot-status-body .status-value.critical, .warning` - 血量值颜色 (4263-4270)

#### 进度条 (4272-4280)
- `.robot-status-body .progress-bar` - 进度条基础样式 (4272-4280)

#### 进度条填充 (4282-4287)
- `.robot-status-body .progress-fill` - 进度条填充样式 (4282-4287)

#### 血量条颜色 (4289-4299)
- `.robot-status-body .health-bar .progress-fill` 颜色变化 (4289-4299)

#### 弹药条颜色 (4301-4306)
- `.robot-status-body .ammo-bar .progress-fill` - 弹药条颜色 (4301-4306)

#### 等级显示 (4308-4313)
- `.robot-status-body .level-header` - 等级头部样式 (4308-4313)

#### 等级徽章 (4315-4326)
- `.robot-status-body .level-badge` - 等级徽章样式 (4315-4326)

#### 功率显示 (4328-4333)
- `.robot-status-body .power-row .status-icon` - 功率图标 (4328-4333)

#### 功率值 (4335-4340)
- `.robot-status-body .power-value` - 功率值样式 (4335-4340)

#### 功率条容器 (4342-4347)
- `.power-bar-container` - 功率条容器 (4342-4347)

#### 功率条 (4349-4356)
- `.power-bar` - 功率条基础样式 (4349-4356)

#### 功率条内部 (4358-4363)
- `.power-bar-inner` - 功率条内部布局 (4358-4363)

#### 功率段 (4365-4368)
- `.power-segment` - 功率段基础样式 (4365-4368)

#### 车辆功率 (4370-4375)
- `.power-segment.vehicle-power` - 车辆功率段 (4370-4375)

#### 充电功率 (4377-4384)
- `.power-segment.charging-power` - 充电功率段 (4377-4384)

#### 超频功率 (4386-4393)
- `.power-segment.boost-power` - 超频功率段 (4386-4393)

#### 功率上限标记 (4395-4400)
- `.power-limit-marker` - 功率上限标记线 (4395-4400)

#### 超电能量条 (4402-4407)
- `.capacitor-bars` - 超电能量条容器 (4402-4407)

#### 能量条行 (4409-4412)
- `.cap-bar-row` - 能量条行样式 (4409-4412)

#### 无超电行 (4414-4417)
- `.cap-bar-row.no-cap` - 无超电行样式 (4414-4417)

#### 能量条标签 (4419-4425)
- `.cap-bar-label` - 能量条标签 (4419-4425)

#### 缓冲和超电标签颜色 (4427-4432)
- `.cap-bar-label.buffer, .capacitor` - 标签颜色 (4427-4432)

#### 能量条轨道 (4434-4441)
- `.cap-bar-track` - 能量条轨道 (4434-4441)

#### 能量条填充 (4443-4446)
- `.cap-bar-fill` - 能量条填充 (4443-4446)

#### 缓冲填充 (4448-4453)
- `.cap-bar-fill.buffer` - 缓冲填充颜色 (4448-4453)

#### 超电填充 (4455-4460)
- `.cap-bar-fill.capacitor` - 超电填充颜色 (4455-4460)

#### 能量条值 (4462-4468)
- `.cap-bar-value` - 能量条数值 (4462-4468)

#### 缓冲和超电值颜色 (4470-4475)
- `.cap-bar-value.buffer, .capacitor` - 值颜色 (4470-4475)

#### 无超电文本 (4477-4481)
- `.no-cap-text` - 无超电提示文本 (4477-4481)

#### 脉冲动画 (4483-4490)
- `@keyframes pulse-critical, pulse-bar` - 脉冲动画 (4483-4490)

#### 设置网格 (4492-4497)
- `.settings-grid` - 设置网格布局 (4492-4497)

#### 设置模态框 (4499-4512)
- `.settings-modal` - 设置模态框样式 (4499-4512)

#### 设置头部 (4514-4521)
- `.settings-header` - 设置头部样式 (4514-4521)

#### 标签页导航 (4523-4528)
- `.tabs-nav` - 标签页导航样式 (4523-4528)

#### 标签页项 (4530-4551)
- `.tab-item` - 标签页项样式 (4530-4551)

#### 活动标签页 (4553-4558)
- `.tab-item.active` - 活动标签页样式 (4553-4558)

#### 标签页内容 (4560-4577)
- `.tabs-content` - 标签页内容样式 (4560-4577)

#### 标签页面板 (4579-4584)
- `.tab-panel` - 标签页面板样式 (4579-4584)

#### 面板区域 (4586-4591)
- `.panel-section` - 面板区域样式 (4586-4591)

#### 区域标题 (4593-4599)
- `.section-title` - 区域标题样式 (4593-4599)

#### 视频源选择器 (4601-4606)
- `.video-source-selector` - 视频源选择器网格 (4601-4606)

#### 源卡片 (4608-4633)
- `.source-card` - 源卡片样式 (4608-4633)

#### 选中卡片 (4635-4642)
- `.source-card.selected` - 选中卡片样式 (4635-4642)

#### 卡片图标 (4644-4649)
- `.card-icon` - 卡片图标样式 (4644-4649)

#### 悬停卡片图标 (4651-4656)
- `.source-card:hover .card-icon, .selected .card-icon` - 悬停和选中图标 (4651-4656)

#### 卡片内容 (4658-4663)
- `.card-content` - 卡片内容样式 (4658-4663)

#### 操作卡片 (4665-4680)
- `.action-card` - 操作卡片样式 (4665-4680)

#### 操作图标 (4682-4687)
- `.action-icon` - 操作图标样式 (4682-4687)

#### 操作内容 (4689-4694)
- `.action-content` - 操作内容样式 (4689-4694)

#### 操作箭头 (4696-4701)
- `.action-arrow` - 操作箭头样式 (4696-4701)

#### 提示文本 (4703-4710)
- `.hint-text` - 提示文本样式 (4703-4710)

#### 设置底部栏 (4712-4717)
- `.settings-footer` - 设置底部栏样式 (4712-4717)

#### HUD 编辑按钮 (4719-4726)
- `.hud-edit-btn` - HUD 编辑按钮样式 (4719-4726)

#### 路径输入组 (4728-4733)
- `.path-input-group` - 路径输入组样式 (4728-4733)

#### 模态框宽版 (4735-4738)
- `.modal-wide` - 宽版模态框 (4735-4738)

#### 表单项 (4740-4745)
- `.form-item` - 表单项样式 (4740-4745)

#### 复选框项 (4747-4752)
- `.checkbox-item` - 复选框项样式 (4747-4752)

#### 单选按钮组 (4754-4759)
- `.radio-group` - 单选按钮组样式 (4754-4759)

#### 单选按钮项 (4761-4766)
- `.radio-item` - 单选按钮项样式 (4761-4766)

#### 路径输入框 (4768-4777)
- `.path-input-group input` - 路径输入框样式 (4768-4777)

#### 浏览按钮 (4779-4786)
- `.browse-btn` - 浏览按钮样式 (4779-4786)

#### 滑块组 (4788-4793)
- `.slider-group` - 滑块组样式 (4788-4793)

#### 滑块标签 (4795-4801)
- `.slider-label` - 滑块标签样式 (4795-4801)

#### 滑块 (4803-4820)
- `.slider` - 滑块样式 (4803-4820)

#### 滑块提示 (4822-4827)
- `.slider-hint` - 滑块提示样式 (4822-4827)

#### 编码类型选择 (4829-4842)
- `.codec-select` - 编码类型选择样式 (4829-4842)

#### 编码提示 (4844-4849)
- `.codec-hint` - 编码提示样式 (4844-4849)

#### 开关样式 (4851-4862)
- `.toggle-option, .toggle-label, .toggle-input, .toggle-switch, .toggle-text` - 开关组件样式 (4851-4862)

#### 编码状态 (4864-4871)
- `.encode-status` - 编码状态显示样式 (4864-4871)

#### 性能预设按钮 (4873-4890)
- `.preset-buttons, .preset-btn` - 性能预设按钮样式 (4873-4890)

#### 通信模式选择器 (4892-4897)
- `.comm-mode-selector` - 通信模式选择器样式 (4892-4897)

#### 通信模式卡片 (4899-4924)
- `.comm-mode-card` - 通信模式卡片样式 (4899-4924)

#### 通信状态 (4926-4931)
- `.comm-status` - 通信状态显示样式 (4926-4931)

#### Pipe 服务器控制 (4933-4938)
- `.pipe-server-control` - Pipe 服务器控制样式 (4933-4938)

#### WebRTC 分发状态 (4940-4945)
- `.webrtc-distribute-status` - WebRTC 分发状态样式 (4940-4945)

#### 信令地址 (4947-4954)
- `.signaling-address` - 信令地址显示样式 (4947-4954)

#### 复制按钮 (4956-4963)
- `.copy-btn` - 复制按钮样式 (4956-4963)

#### 已连接客户端 (4965-4970)
- `.connected-clients` - 已连接客户端显示样式 (4965-4970)

#### UDP 设置网格 (4972-4977)
- `.form-grid-2col` - UDP 设置网格 (4972-4977)

#### UDP 状态区域 (4979-4984)
- `.udp-status-section` - UDP 状态区域样式 (4979-4984)

#### UDP 状态行 (4986-4991)
- `.status-row-inline` - UDP 状态行样式 (4986-4991)

#### UDP 状态徽章 (4993-5008)
- `.udp-status` - UDP 状态徽章样式 (4993-5008)

#### UDP 统计 (5010-5015)
- `.udp-stats` - UDP 统计样式 (5010-5015)

#### 统计项 (5017-5024)
- `.stat-item` - 统计项样式 (5017-5024)

#### UDP 控制按钮 (5026-5041)
- `.udp-control-buttons, .udp-btn` - UDP 控制按钮样式 (5026-5041)

#### MQTT 状态区域 (5043-5048)
- `.mqtt-status-section` - MQTT 状态区域样式 (5043-5048)

#### MQTT 状态徽章 (5050-5065)
- `.mqtt-status` - MQTT 状态徽章样式 (5050-5065)

#### MQTT 统计 (5067-5072)
- `.mqtt-stats` - MQTT 统计样式 (5067-5072)

#### MQTT 控制按钮 (5074-5089)
- `.mqtt-control-buttons, .mqtt-btn` - MQTT 控制按钮样式 (5074-5089)

#### 只读输入框 (5091-5094)
- `.readonly-input` - 只读输入框样式 (5091-5094)

#### 复选框标签 (5096-5101)
- `.checkbox-label` - 复选框标签样式 (5096-5101)

#### 本地 Broker 区域 (5103-5108)
- `.local-broker-section` - 本地 Broker 区域样式 (5103-5108)

#### 本地 Broker 配置 (5110-5115)
- `.local-broker-config` - 本地 Broker 配置样式 (5110-5115)

#### 内联表单 (5117-5120)
- `.inline-form` - 内联表单样式 (5117-5120)

#### 端口输入框 (5122-5125)
- `.port-input` - 端口输入框样式 (5122-5125)

#### Broker 状态徽章 (5127-5142)
- `.broker-status-badge` - Broker 状态徽章样式 (5127-5142)

#### 本地 Broker 提示 (5144-5149)
- `.local-broker-hint` - 本地 Broker 提示样式 (5144-5149)</content>
<parameter name="filePath">c:\Users\Administrator\Desktop\SharkClientVue\Dashboard-outline.md

Step1：用 AI 提取公共类型与常量（先拆基础层）
1. AI 指令设计（复制到 Cline/Cursor）
plaintext
请分析Dashboard.vue的代码，完成以下任务：
1. 提取所有TypeScript类型/接口（如VideoSource、DetectionResult、RobotConfig等），输出完整代码到src/components/Dashboard/types.ts；
2. 提取所有常量（如DEFAULT_ROBOT_CONFIG、DEFAULT_UDP_PORT、SUPPORTED_COMMUNICATION_MODES等），输出完整代码到src/components/Dashboard/constants.ts；
3. 确保类型/常量命名规范，带清晰注释。

输出格式：
先输出types.ts的完整代码，再输出constants.ts的完整代码，可直接复制到文件中。
2. AI 输出校验（人工必做！）
检查types.ts：是否包含所有接口（如EncodingConfig、CommunicationMode），类型定义是否与原文件一致；
检查constants.ts：是否遗漏关键常量（如FRAME_PROCESS_THRESHOLD），常量值是否与原文件一致；
修复 AI 错误：若 AI 漏提某类型，手动补充（比如 AI 可能忽略CanvasConfig类型，需从原文件复制）。
3. 原文件改造（AI + 人工）
让 AI 在原Dashboard.vue中添加导入语句：
plaintext
请在Dashboard.vue的<script setup lang="ts">开头添加：
- 从./components/Dashboard/types导入所有类型；
- 从./components/Dashboard/constants导入所有常量；
并删除原文件中重复的类型/常量定义。
三、Step2：用 AI 拆分功能子组件（按模块逐个拆）
模块 1：VideoSourceManager.vue（视频源管理）
AI 指令（精准拆分）
plaintext
请拆分Dashboard.vue中的“视频源管理模块”到src/components/Dashboard/VideoSourceManager.vue，要求：
1. 包含的功能：
   - 摄像头设备枚举（enumerateCameraDevices方法）；
   - 视频源类型切换（handleSourceTypeChange方法）；
   - 视频源连接/断开（connectVideoSource/disconnectVideoSource方法）；
   - 对应的模板（设备选择下拉框、文件上传、UDP端口输入、控制按钮）；
   - 相关样式（.video-source-manager类下的所有样式）。
2. 组件内部状态：cameraDevices、selectedVideoSource、isVideoConnected；
3. 定义emits：video-connected（传递连接状态）；
4. 导入types.ts中的VideoSource类型，constants.ts中的DEFAULT_UDP_PORT常量；
5. 输出完整的.vue文件代码（<template>+<script setup>+<style scoped>）。
AI 输出校验
模板：是否包含所有视频源相关 UI（如摄像头选择下拉框、UDP 端口输入框）；
逻辑：是否保留enumerateCameraDevices的完整逻辑（如navigator.mediaDevices.enumerateDevices()调用）；
通信：是否正确定义emits: ['video-connected']，并在连接成功后触发；
样式：是否保留.video-source-manager的所有样式，且添加scoped。
模块 2：DetectionService.vue（目标检测服务）
AI 指令
plaintext
请拆分Dashboard.vue中的“目标检测服务模块”到src/components/Dashboard/DetectionService.vue，要求：
1. 包含的功能：
   - 通信初始化（initCommunication方法，支持WebSocket/Pipe）；
   - 视频帧发送（sendFrame方法）；
   - 检测结果接收（handleDetectionResult方法）；
   - 帧处理流控（frameThrottle逻辑）；
   - 对应的模板（通信状态显示、检测结果数量展示）；
   - 相关样式（.detection-service类下的所有样式）。
2. 组件内部状态：isCommunicationConnected、detectionResults、currentCommunicationMode；
3. 接收props：videoSource（来自父组件的视频源信息）；
4. 定义emits：detection-update（传递检测结果）；
5. 导入types.ts中的DetectionResult、CommunicationMode类型，constants.ts中的相关常量；
6. 输出完整的.vue文件代码。
AI 输出校验
通信逻辑：是否保留 WebSocket 的onopen/onmessage事件，Pipe 的connect逻辑；
Props 定义：是否正确声明videoSource的类型（VideoSource）；
流控逻辑：是否保留FRAME_PROCESS_THRESHOLD的使用，避免帧处理过载。
模块 3：RobotStateManager.vue（机器人状态管理）
AI 指令
plaintext
请拆分Dashboard.vue中的“机器人状态管理模块”到src/components/Dashboard/RobotStateManager.vue，要求：
1. 包含的功能：
   - 等级切换（switchLevel方法）；
   - 状态更新（updateHp/updateEnergy方法）；
   - 配置加载（loadRobotConfig方法）；
   - 对应的模板（等级选择器、血量/能量条、属性展示）；
   - 相关样式（.robot-state类下的所有样式）。
2. 组件内部状态：robotConfig、currentLevel；
3. 接收props：detectionResults（来自父组件的检测结果，用于触发能量更新）；
4. 导入types.ts中的RobotConfig类型，constants.ts中的DEFAULT_ROBOT_CONFIG常量；
5. 输出完整的.vue文件代码。
AI 输出校验
状态逻辑：是否保留robotConfig的计算逻辑（如等级提升后属性加成）；
Props 接收：是否正确处理detectionResults的变化（如检测到目标时增加能量）。
模块 4：PerformanceOptimizer.vue（性能优化）
AI 指令
plaintext
请拆分Dashboard.vue中的“性能优化模块”到src/components/Dashboard/PerformanceOptimizer.vue，要求：
1. 包含的功能：
   - Canvas初始化（initCanvas方法）；
   - GPU编码配置（toggleGpuAcceleration方法）；
   - 帧优化处理（optimizeFrame方法）；
   - 基准测试（runBenchmark方法）；
   - 对应的模板（Canvas容器、性能指标展示、GPU开关）；
   - 相关样式（.performance-optimizer类下的所有样式）。
2. 组件内部状态：encodingConfig、canvasRef、benchmarkResult；
3. 接收props：videoFrame（来自父组件的视频帧数据）；
4. 导入types.ts中的EncodingConfig类型，constants.ts中的DEFAULT_ENCODING_CONFIG常量；
5. 输出完整的.vue文件代码。
AI 输出校验
Canvas 逻辑：是否保留canvasRef的初始化和帧绘制逻辑；
性能逻辑：是否保留requestAnimationFrame的使用，避免卡顿。
模块 5：ConfigPanels.vue（配置面板）
AI 指令
plaintext
请拆分Dashboard.vue中的“配置面板模块”到src/components/Dashboard/ConfigPanels.vue，要求：
1. 包含的功能：
   - 通信模式切换（handleCommunicationModeChange方法）；
   - 编码参数配置（handleEncodingConfigChange方法）；
   - 对应的模板（通信模式下拉框、编码参数输入框、保存按钮）；
   - 相关样式（.config-panels类下的所有样式）。
2. 组件内部状态：tempCommunicationMode、tempEncodingConfig；
3. 接收props：defaultConfig（来自父组件的默认配置）；
4. 定义emits：config-changed（传递修改后的配置）；
5. 导入types.ts中的CommunicationMode、EncodingConfig类型；
6. 输出完整的.vue文件代码。
AI 输出校验
配置逻辑：是否保留tempEncodingConfig的双向绑定（如比特率 / FPS 输入）；
事件触发：是否在保存时触发config-changed，传递完整配置对象。
四、Step3：用 AI 重构根组件 Dashboard.vue
AI 指令
plaintext
请重构根组件Dashboard.vue，要求：
1. 导入所有子组件（VideoSourceManager、DetectionService、RobotStateManager、PerformanceOptimizer、ConfigPanels）；
2. 模板中按原布局组合子组件，保留全局Canvas（预览画布）；
3. 定义全局状态：previewCanvas（Canvas引用）、globalConfig（整合所有配置）；
4. 处理子组件间通信：
   - VideoSourceManager的video-connected事件 → 更新全局视频连接状态；
   - DetectionService的detection-update事件 → 传递给RobotStateManager；
   - ConfigPanels的config-changed事件 → 更新globalConfig；
5. 保留原文件的全局样式（.dashboard-container、.preview-canvas）；
6. 输出完整的根组件代码。
AI 输出校验
组件导入：是否所有子组件路径正确（如import VideoSourceManager from './components/Dashboard/VideoSourceManager.vue'）；
通信处理：是否通过父组件中转事件（如<VideoSourceManager @video-connected="handleVideoConnected" />）；
全局状态：是否保留previewCanvas的 ref 定义，且传递给 PerformanceOptimizer 组件。
五、Step4：AI 生成 Pinia 状态管理（跨组件共享）
AI 指令
plaintext
请为Dashboard模块创建Pinia状态管理文件：src/store/modules/dashboard.ts，要求：
1. 定义状态：
   - videoConnected: boolean（视频源连接状态）；
   - detectionResults: DetectionResult[]（检测结果）；
   - robotEnergy: number（机器人能量）；
   - globalConfig: EncodingConfig & { communicationMode: CommunicationMode }（全局配置）。
2. 定义actions：
   - setVideoConnected(status: boolean)；
   - updateDetectionResults(results: DetectionResult[])；
   - updateRobotEnergy(change: number)；
   - setGlobalConfig(config: any)。
3. 导入types.ts中的类型，constants.ts中的默认常量；
4. 输出完整的Pinia store代码。
AI 输出校验
状态定义：是否包含所有跨组件共享状态；
Actions 逻辑：是否正确更新状态（如updateRobotEnergy中限制能量范围 0-100）；
类型导入：是否正确引用DetectionResult、EncodingConfig等类型。
六、Step5：人工兜底：AI 拆分后的必查项
1. 功能完整性校验
运行项目：npm run dev，检查每个功能是否与原文件一致：
✅ 视频源切换（摄像头→文件→UDP）是否正常；
✅ 目标检测结果是否实时显示；
✅ 机器人等级切换后属性是否正确更新；
✅ 配置面板修改后是否生效（如 GPU 加速开关）。
2. 代码规范校验
执行npm run lint，修复 AI 生成的语法错误（如 AI 可能遗漏分号、变量未定义）；
检查组件命名：是否全部为 PascalCase（如VideoSourceManager.vue）；
检查样式作用域：所有子组件样式是否带scoped，避免样式污染。
3. 常见 AI 错误修复
AI 常见错误	修复方法
子组件路径错误	手动修正 import 路径（如 AI 写成./Dashboard/VideoSourceManager→改为./components/Dashboard/VideoSourceManager）；
事件名大小写错误	统一事件名为 kebab-case（如 AI 写成videoConnected→改为video-connected）；
类型引用缺失	在子组件中补充 import（如import { VideoSource } from './types'）；
状态更新逻辑遗漏	从原文件复制缺失的逻辑（如 AI 漏写 UDP 流的socket.onmessage处理）；
4. 性能优化（人工补充）
给频繁更新的状态加防抖（如检测结果更新）：
typescript
运行
// 在DetectionService.vue中
import { debounce } from 'lodash';
const handleDetectionResult = debounce((results) => {
  emit('detection-update', results);
}, 50);
给 Canvas 添加懒加载：
vue
<!-- PerformanceOptimizer.vue -->
<canvas ref="canvasRef" v-if="videoConnected"></canvas>
七、Step6：AI 生成文档（可选，提升可维护性）
AI 指令
plaintext
请为Dashboard模块生成README.md，包含：
1. 模块结构说明（子组件职责+目录树）；
2. 组件间通信关系（用Mermaid流程图展示）；
3. Pinia状态管理说明；
4. 常见问题排查（如视频源连接失败、检测无结果）。
八、最终交付物清单（确保无遗漏）
src/components/Dashboard/目录下的子组件：
VideoSourceManager.vue
DetectionService.vue
RobotStateManager.vue
PerformanceOptimizer.vue
ConfigPanels.vue
types.ts
constants.ts
src/store/modules/dashboard.ts（Pinia 状态）；
重构后的src/Dashboard.vue（根组件）；
README.md（模块文档）。
通过以上流程，AI 负责 “机械性拆分”，人工负责 “逻辑校验 + 细节修复”，既能利用 AI 的效率，又能保证拆分后的代码质量。如果 AI 在某一步输出不符合预期，可针对性调整指令（比如补充 “保留原文件中的 XXX 方法”），让 AI 重新生成。
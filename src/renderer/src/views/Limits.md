背景：这是一个基于Vue 3 + TypeScript + Element Plus的仪表盘组件（Dashboard.vue），核心功能包括：
1. 视频源管理（摄像头/本地文件/UDP流）；
2. 目标检测服务（WebSocket/Pipe通信+帧处理）；
3. 机器人状态管理（血量/能量/等级配置）；
4. 性能优化（GPU编码/Canvas复用/基准测试）；
5. 配置面板（通信模式/编码参数设置）。

约束条件：
- 保留Vue 3 Composition API（<script setup lang="ts">）语法；
- 严格遵循项目ESLint规则（如组件命名PascalCase、属性排序）；
- 拆分后功能100%与原文件一致，不新增/删减逻辑；
- 子组件间通过props/emits通信，跨组件共享状态用Pinia；
- 提取公共类型到types.ts，公共常量到constants.ts。
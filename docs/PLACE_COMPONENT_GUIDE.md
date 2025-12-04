# 放置组件功能使用指南

## 功能概述

在 Dashboard 视图中，右键点击空白区域可以打开全局菜单，选择"放置组件"选项，可以从预设的图形模板库中选择并放置到画布上。

## 功能特点

1. **三级菜单结构**
   - 一级：放置组件
   - 二级：类别选择（基础组件、动态组件、固定组件）
   - 三级：具体模板列表

2. **自动切换绘图模式**
   - 选择模板后，如果未处于绘图模式，会自动切换到绘图模式
   - 模板会立即加载到画布上

3. **模板分类**
   - **Basic（基础组件）**: `resources/CustomElement/Basic/`
     - 准星、边框等基础图形
   - **Dynamic（动态组件）**: `resources/CustomElement/Dynamic/`
     - 血量指示器等需要动态更新的组件
   - **Fix（固定组件）**: `resources/CustomElement/Fix/`
     - 警告区域等固定位置的组件

## 使用方法

### 1. 打开右键菜单

- 在 Dashboard 视图的空白区域（视频画面上）点击右键
- 确保没有点击到任何面板或HUD元素

### 2. 选择模板

1. 在菜单中找到"放置组件"选项（带有 ▶ 箭头）
2. 鼠标悬停会展开二级菜单，显示三个类别
3. 悬停在任意类别上会展开三级菜单，显示该类别下的所有模板
4. 点击任意模板名称即可加载到画布

### 3. 编辑和保存

- 加载后的模板会显示在绘图层上
- 可以使用绘图工具编辑、移动、调整大小
- 可以将编辑后的结果保存为新配置

## 模板格式

模板使用 XML 格式存储，结构示例：

```xml
<?xml version="1.0" encoding="UTF-8"?>
<FixedGraphic>
  <Element type="line" color="#00ff00" lineWidth="2">
    <Points>[{"x":640,"y":350},{"x":640,"y":370}]</Points>
  </Element>
  <Element type="circle" color="#00ff00" lineWidth="1">
    <Circle>{"x":640,"y":360,"r":5}</Circle>
  </Element>
</FixedGraphic>
```

支持的元素类型：

- `line`: 直线
- `rect`: 矩形
- `circle`: 圆形
- `text`: 文本
- `eraser`: 橡皮擦路径

## 添加自定义模板

1. 在对应的文件夹中创建 `.xml` 文件：
   - 基础组件: `resources/CustomElement/Basic/`
   - 动态组件: `resources/CustomElement/Dynamic/`
   - 固定组件: `resources/CustomElement/Fix/`

2. 使用上述XML格式编写模板内容

3. 重启应用，模板会自动出现在右键菜单中

## 技术实现

### 架构流程

```
用户右键 → HudContextMenu → 选择模板
  → Dashboard.handlePlaceGraphicTemplate
  → DrawingLayer.loadTemplateFromXML
  → 渲染到画布
```

### 关键组件

1. **主进程 (main/index.ts)**
   - `graphic:get-all-categories`: 读取所有类别的模板

2. **右键菜单 (HudContextMenu.vue)**
   - 展示三级菜单
   - 发射 `place-graphic-template` 事件

3. **Dashboard (Dashboard.vue)**
   - 处理模板放置事件
   - 调用 DrawingLayer 的加载方法

4. **绘图层 (DrawingLayer.vue)**
   - `loadTemplateFromXML()`: 解析XML并加载到画布
   - 支持编辑、保存功能

## 示例模板

项目已内置以下示例模板：

- **准星** (`Basic/准星.xml`): 绿色十字准星 + 中心圆点
- **边框** (`Basic/边框.xml`): 白色矩形边框 + 十字分割线
- **血量指示器** (`Dynamic/血量指示器.xml`): 红色血量条框架
- **警告区域** (`Fix/警告区域.xml`): 黄色警告标记 + WARNING文字

## 注意事项

1. 模板坐标是绝对坐标，加载后可能需要手动调整位置
2. 大量复杂模板可能影响渲染性能
3. 模板文件名会直接显示在菜单中，建议使用有意义的中文名称
4. XML格式错误的模板会被跳过，不会显示在菜单中

## 未来扩展

- [ ] 支持模板预览缩略图
- [ ] 支持拖拽式模板放置
- [ ] 支持模板参数化配置（颜色、大小等）
- [ ] 支持从绘图层导出为模板

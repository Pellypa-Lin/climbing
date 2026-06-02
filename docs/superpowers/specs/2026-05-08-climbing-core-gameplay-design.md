# 攀岩小游戏 — 核心玩法设计文档

## Context

在 Cocos Creator 3.8.8 2D 空项目中实现攀岩解谜游戏的核心玩法。目标是制作一个可发布为微信小程序的攀岩游戏，按照「核心玩法 → 关卡系统 → 小程序适配」顺序迭代。本文档覆盖第一阶段：角色拖拽 + 支点吸附的物理逻辑。

---

## 1. 设计决策汇总

| 维度 | 决定 |
|---|---|
| 攀岩类型 | 路线解谜型 — 确定性步骤，注重策略规划 |
| 操作方式 | 单肢体拖拽 — 一次移动一只手或脚 |
| 物理方案 | Box2D 物理驱动 — RigidBody2D + DistanceJoint2D |
| 耐力系统 | 拖拽消耗 (25/s)，锚定恢复 (30/s)，归零坠落 |
| 坠落条件 | 耐力=0 或 双手同时不锚定 |
| 美术风格 | 极简扁平矢量 — 暖浅棕背景 + 几何角色 + 双色支点 |

---

## 2. 美术规格

### 背景
- 色值: `#E8D5B7` (暖浅棕)
- Camera backgroundColor 直接设置，无需 Sprite

### 角色
- 头部: 浅棕色 (`#D4A574`) 圆形，直径约 24px
- 躯干: 玫红色 (`#C0395C`) 矩形/梯形，下方叠加黑色 (`#2C2C2C`) 短裤
- 四肢: 浅棕色 (`#D4A574`) 细长矩形条，宽约 5-6px
- 脚部: 黑色小矩形鞋子 (`#1A1A1A`)
- 无面部细节

### 支点
- 绿色水滴形 (`#5D8A5E`): 上宽下窄的圆角三角形，中心有深色 (`#3D6B3E`) 圆点标记
- 黄色椭圆形 (`#E8C547`): 不规则扁椭圆，中心有深黄色 (`#C4A020`) 圆点标记

---

## 3. 角色节点层级 & 组件配置

```
Canvas
└── GameWorld (Layer: UI + Physics2D)
    ├── Holds (空容器节点)
    │   └── Hold_01 ~ Hold_N
    │       └── [HoldPoint.ts] + [CircleCollider2D (isSensor: true)]
    │
    └── Climber
        └── [ClimbController.ts]
        ├── Torso
        │   └── [RigidBody2D] + [BoxCollider2D] + [BodyPhysics.ts]
        ├── LeftArm
        │   ├── LeftUpperArm  [通过 HingeJoint2D 连接到 Torso]
        │   └── LeftHand
        │       └── [CircleCollider2D] + [LimbDragHandler.ts (limbType: HAND)]
        ├── RightArm
        │   ├── RightUpperArm [通过 HingeJoint2D 连接到 Torso]
        │   └── RightHand
        │       └── [CircleCollider2D] + [LimbDragHandler.ts (limbType: HAND)]
        ├── LeftLeg
        │   ├── LeftThigh     [通过 HingeJoint2D 连接到 Torso]
        │   └── LeftFoot
        │       └── [CircleCollider2D] + [LimbDragHandler.ts (limbType: FOOT)]
        └── RightLeg
            ├── RightThigh    [通过 HingeJoint2D 连接到 Torso]
            └── RightFoot
                └── [CircleCollider2D] + [LimbDragHandler.ts (limbType: FOOT)]
```

### 编辑器配置步骤

1. **创建 GameWorld 节点**: Canvas 下新建空节点，命名为 `GameWorld`
2. **创建支点容器**: GameWorld 下新建空节点，命名为 `Holds`
3. **添加支点**: 在 Holds 下创建子节点，每个包含:
   - `HoldPoint.ts` 组件
   - `CircleCollider2D` 组件，`isSensor` 勾选，`radius` 约 30px
   - 绿色水滴或黄色椭圆 Sprite
4. **创建 Climber 根节点**: GameWorld 下新建空节点，挂载 `ClimbController.ts`
5. **创建 Torso**: Climber 下新建节点，挂载:
   - `RigidBody2D`: Type=Dynamic, gravityScale=3.0, mass=10
   - `BoxCollider2D`: size 约 16×45
   - `BodyPhysics.ts`
   - Sprite: 玫红色矩形 + 黑色短裤
6. **创建四肢**: 每个肢体结构为 Arm/Leg → Upper/Thigh + Hand/Foot:
   - UpperArm/Thigh: 通过 `HingeJoint2D` 连接到 Torso
   - Hand/Foot: 挂载 `CircleCollider2D` + `LimbDragHandler.ts`

---

## 4. TypeScript 脚本设计

### 4.1 GameConfig.ts — 常量集中管理

```typescript
export const GameConfig = {
    MAX_STAMINA: 100,
    STAMINA_DRAIN_RATE: 25,
    STAMINA_RECOVERY_RATE: 30,
    SNAP_RADIUS: 80,
    BREAK_FORCE: 2000,
    LIMB_REACH: 250,
    BODY_MASS: 10,
    GRAVITY_SCALE: 3.0,
    STABILITY_CHECK_INTERVAL: 0.1,
};
```

### 4.2 HoldPoint.ts — 支点数据

属性: isOccupied, occupiedBy, holdType, isBreakable
方法: getWorldPosition(), occupy(limb), release()

### 4.3 LimbDragHandler.ts — 拖拽 & 吸附

枚举 LimbType: HAND | FOOT
状态机: FREE → DRAGGING → ATTACHED (及反向转换)
关键方法: onTouchStart/Move/End, findClosestHold, attachToHold, detachFromHold

### 4.4 BodyPhysics.ts — 躯干物理

管理 RigidBody2D 参数和躯干到四肢的内部关节

### 4.5 ClimbController.ts — 全局控制器

管理耐力值、锚定列表、坠落判定、关节受力检测

---

## 5. 交互流程

### 拖拽流程
1. 手指触摸 Hand/Foot → `onTouchStart`
2. 手指移动 → `onTouchMove` 更新肢体位置 (限制 limbReach)
3. 手指抬起 → `onTouchEnd`: 最近支点 < snapRadius → 吸附; 否则回弹

### 坠落流程
1. 触发条件 (耐力=0 或 双手同空)
2. 销毁所有 DistanceJoint2D
3. Torso RigidBody2D 受重力下落
4. 超出画面 → resetLevel()

---

## 6. 文件清单

```
assets/
├── scripts/
│   ├── GameConfig.ts
│   ├── ClimbController.ts
│   ├── LimbDragHandler.ts
│   ├── HoldPoint.ts
│   └── BodyPhysics.ts
└── scenes/
    └── GameScene.scene
```

## 7. 验证方案

1. 拖拽手臂到支点附近 → 确认吸附
2. 拖拽已吸附肢体远离 → 确认关节销毁
3. 拖拽 4 秒以上 → 耐力归零坠落
4. 仅1手锚定时拖拽该手离开 → 坠落
5. 吸附成功后停止 → 耐力回升
6. 仅1手锚定 → 身体自然下垂

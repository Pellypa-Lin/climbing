# 攀岩小游戏 — 产品需求文档 v2.0

> 产品经理：AI PM | 日期：2026-06-02 | 目标平台：微信小游戏
>
> 本文档面向**程序员**实施，包含完整的需求规格、交互逻辑和数据定义。不包含具体代码实现。

---

## 目录

1. [项目概况](#1-项目概况)
2. [当前进度审计](#2-当前进度审计)
3. [技术架构概览](#3-技术架构概览)
4. [Phase 2 — 关卡内容 + 计时星级](#4-phase-2--关卡内容--计时星级)
5. [Phase 3 — 体验打磨](#5-phase-3--体验打磨)
6. [Phase 4 — 微信小游戏适配](#6-phase-4--微信小游戏适配)
7. [Phase 5 — 新手引导 & 留存](#7-phase-5--新手引导--留存)
8. [Phase 6 — 玩法扩展（可选）](#8-phase-6--玩法扩展可选)
9. [附录](#9-附录)

---

## 1. 项目概况

### 1.1 产品定义

一款基于物理模拟的攀岩解谜小游戏。玩家通过拖拽角色的四肢攀附到岩壁支点上，逐步向上攀登。核心乐趣在于路线规划——先移动哪个肢体、如何分配体力、在有限支点间找到最优解。

### 1.2 技术栈

| 项目 | 详情 |
|---|---|
| 引擎 | Cocos Creator 3.8.8 |
| 物理 | Box2D (2D Physics) |
| 语言 | TypeScript (strict: false) |
| 设计分辨率 | 1280 × 720（横屏） |
| 目标平台 | 微信小游戏（Web 端仅用于开发调试） |

### 1.3 游戏流程

```
主菜单 (HomeScene)
  └─ 选择关卡卡片
       └─ 进入游戏场景 (scene.scene)
            ├─ 拖拽四肢攀登
            ├─ [通关] → 胜利弹窗 → 解锁下一关 → 返回主菜单
            └─ [坠落] → 失败弹窗 → 重试 / 返回主菜单
```

---

## 2. 当前进度审计

### 2.1 已实现功能

| 模块 | 状态 | 说明 |
|---|---|---|
| 核心交互 | ✅ 完成 | 四肢拖拽（单肢体操作）、支点吸附/释放 |
| 物理骨架 | ✅ 完成 | 17 节点 Ragdoll（Box2D HingeJoint2D），含躯干拉力 |
| 支点系统 | ✅ 完成 | PolygonCollider2D 精确检测 → Sprite 边界 → 圆形兜底。静态注册模式（`Fulcrum._all`），容量管理，高亮反馈 |
| 体力系统 | ✅ 完成 | 拖拽消耗 25/s，空闲恢复 30/s，径向环 UI（Sprite.FILLED + RADIAL）跟随头部 |
| 坠落检测 | ✅ 完成 | 双条件：体力归零 / 双手同时脱锚。Y 阈值兜底（fallThresholdY = -200） |
| 关卡框架 | ✅ 完成 | 6 关定义（LevelConfig），顺序解锁（localStorage 持久化），首关默认解锁 |
| 通关条件 | ✅ 完成 | `isVictory` 支点被手部吸附 → 触发胜利 |
| 主菜单 | ✅ 完成 | 程序化 3×2 卡片网格（HomeUI），锁定/解锁状态 + 难度星级展示 |
| 游戏 UI | ✅ 完成 | 失败弹窗（重新开始 / 返回首页），通关弹窗（再来一次 / 返回首页） |
| 状态重置 | ✅ 完成 | 初始状态快照（位置/角度/速度），支点全部清空 |

### 2.2 技术债务 & 待改进

| 问题 | 严重程度 | 说明 |
|---|---|---|
| 6 关共用同一场景 | 🔴 高 | `LevelConfig` 中 6 个关卡的 `sceneName` 均为 `'scene'`，支点布局完全相同 |
| 无通关计时/星级 | 🔴 高 | 通关即通关，无玩家表现评定。HomeUI 的星星仅展示关卡难度，非玩家成绩 |
| 手脚体力消耗相同 | 🟡 中 | 手部和脚部拖拽消耗无差异（均为 25/s） |
| 大量调试日志 | 🟡 中 | 多个文件中存在 `console.log`，应清理或改为条件日志 |
| 无音频 | 🟡 中 | 完全静默，无 BGM、无 SFX |
| UI 全部程序化生成 | 🟡 中 | HomeUI 的卡片、GameUI 的按钮均为代码动态创建，缺少预制体，视觉粗糙 |
| 无新手引导 | 🟡 中 | 第 1 关无任何提示，新玩家不知道如何操作 |
| 无视觉反馈 | 🟢 低 | 吸附成功无粒子特效，体力低无警告动画，坠落无震屏 |

### 2.3 文件清单

```
assets/
├── scene.scene              ← 游戏场景（6 关共用）
├── HomeScene.scene           ← 主菜单场景
├── scripts/
│   ├── GameConfig.ts         ← 物理常量 + 体力参数
│   ├── ClimbController.ts    ← 全局控制器（输入/体力/坠落/通关）
│   ├── LimbDragHandler.ts    ← 单肢体拖拽/吸附/约束
│   ├── Fulcrum.ts            ← 支点（碰撞检测/吸附/高亮）
│   ├── BodyPhysics.ts        ← 躯干物理组件
│   ├── StaminaRing.ts        ← 体力环 UI
│   ├── HomeUI.ts             ← 主菜单（卡片网格/点击检测）
│   ├── GameUI.ts             ← 游戏内 UI（按钮/点击检测）
│   └── LevelConfig.ts        ← 关卡定义/解锁逻辑/进度持久化
```

---

## 3. 技术架构概览

### 3.1 组件关系

```
HomeScene                        scene.scene (游戏场景)
┌──────────────┐                 ┌──────────────────────────┐
│ HomeUI       │                 │ Canvas                   │
│ - 卡片网格    │                 │ ├── Camera               │
│ - 点击检测    │                 │ ├── GameUI               │
│ - 关卡选择    │                 │ │   - RestartButton      │
└──────────────┘                 │ │   - HomeButton         │
                                 │ ├── Climber (根节点)      │
                                 │ │   └── ClimbController   │
                                 │ │       (全局控制器)       │
                                 │ │   ├── Torso             │
                                 │ │   │   ├── Head          │
                                 │ │   │   ├── Shoulder_L/R  │
                                 │ │   │   ├── Hip_L/R       │
                                 │ │   ├── LeftHand          │
                                 │ │   │   └── LimbDragHandler│
                                 │ │   ├── RightHand         │
                                 │ │   ├── LeftFoot          │
                                 │ │   └── RightFoot         │
                                 │ ├── Holds                 │
                                 │ │   ├── Hold1 (Fulcrum)   │
                                 │ │   ├── Hold2 (Fulcrum)   │
                                 │ │   └── Hold3 (Fulcrum)   │
                                 │ └── StaminaRing           │
                                 └──────────────────────────┘
```

### 3.2 核心数据流

```
用户触摸屏幕
  → ClimbController.toLocal()        坐标转换（屏幕→世界→Climber局部）
  → ClimbController.beginDrag()      命中检测（距四肢距离 < touchRadius）
  → LimbDragHandler.startDrag()      切换到 Kinematic 模式
  → LimbDragHandler.updateDrag()     约束在 pivot 范围内 + 高亮附近支点
  → LimbDragHandler.endDrag()        检测支点吸附 / 释放为 Dynamic
       ├─ 吸附 → Fulcrum.snap()      → 保持 Kinematic，固定在吸附位置
       └─ 未吸附 → RigidBody2D Dynamic → 自由下落
```

### 3.3 体力系统

```
ClimbController.update()
  ├─ 正在拖拽 → 体力 -= STAMINA_DRAIN_RATE × dt  (25/s)
  │   └─ 体力 ≤ 0 → 坠落
  └─ 未拖拽   → 体力 += STAMINA_RECOVERY_RATE × dt (30/s)，上限 100

StaminaRing.setProgress(ratio)
  → fillSprite.fillRange = ratio  (0~1)
  → 体力环跟随 Head 节点世界坐标
```

### 3.4 关卡解锁

```
localStorage: "climbing_last_completed_level" = <最高通关关卡 ID>

isLevelUnlocked(id):
  关卡 1 → 永远解锁
  其他关卡 → lastCompletedLevel >= unlockRequirement

setLastCompletedLevel(id):
  仅当 id > 当前记录时才写入（保证最高纪录）
```

---

## 4. Phase 2 — 关卡内容 + 计时星级

> **优先级：最高** | 预计工时：1 周

### 4.1 创建独立关卡场景

**需求**：6 个关卡各拥有独立的 `.scene` 文件，使每关可独立编辑支点布局。

**现状**：`LevelConfig.LEVELS[].sceneName` 全部指向 `'scene'`。

**实施步骤**：

1. **复制场景文件**：以 `scene.scene` 为模板，复制 6 份：
   - `level_1.scene`、`level_2.scene`、`level_3.scene`
   - `level_4.scene`、`level_5.scene`、`level_6.scene`
   - 每个 `.scene` 文件需要对应的 `.meta` 文件（UUID 必须唯一，建议用 `uuidgen` 生成）

2. **更新 LevelConfig.ts**：将 `sceneName` 字段从 `'scene'` 改为对应的 `'level_1'` ~ `'level_6'`。

3. **场景注册**：在 Cocos Creator 编辑器中打开项目，确保 6 个新场景出现在「构建发布」的场景列表中。

**产物**：6 个独立 .scene 文件 + LevelConfig.ts 更新

---

### 4.2 设计 6 条攀岩路线

**需求**：每关的支点数量、位置、类型不同，形成递进难度曲线。

**设计原则**：
- 支点类型：普通支点（绿色水滴 `#5D8A5E`）和通关支点（黄色椭圆 `#E8C547`，`isVictory: true`）
- 通关支点只有一个，位于路线顶端
- 难度递进：间距增大、支点数量增多、必经路线变多

**各关卡参数**：

| 关卡 | 难度 | 支点总数 | 普通支点 | 通关支点 Y | 核心特征 |
|---|---|---|---|---|---|
| 1 | ★☆☆ | 3 | 2 | ~220 | 入门：起点密集，通关支点低，短距离即可到达 |
| 2 | ★☆☆ | 3 | 2 | ~240 | 巩固：与第 1 关类似但支点间距稍大 |
| 3 | ★★☆ | 4 | 3 | ~250 | 进阶：增加 1 个支点，需要中间换手 |
| 4 | ★★☆ | 5 | 4 | ~280 | 挑战：支点间距增大，需要规划手脚顺序 |
| 5 | ★★★ | 6 | 5 | ~310 | 困难：远距离，需要多次换手和体力管理 |
| 6 | ★★★ | 7 | 6 | ~350 | 最难：长路线，考验路线规划和体力分配 |

**支点坐标推荐**（设计分辨率 1280×720，Climber 起点约 (0, 0)）：

- **Level 1**：Hold1(-60, 100), Hold2(60, 100), Victory(0, 220)
- **Level 2**：Hold1(-80, 80), Hold2(80, 80), Victory(0, 240)
- **Level 3**：Hold1(-100, 60), Hold2(70, 110), Hold3(-30, 180), Victory(0, 250)
- **Level 4**：Hold1(-90, 50), Hold2(110, 80), Hold3(-80, 160), Hold4(50, 180), Victory(0, 280)
- **Level 5**：Hold1(-50, 60), Hold2(100, 50), Hold3(-100, 140), Hold4(40, 170), Hold5(-30, 240), Victory(10, 310)
- **Level 6**：Hold1(-40, 40), Hold2(90, 60), Hold3(-110, 110), Hold4(70, 140), Hold5(-60, 210), Hold6(30, 260), Victory(0, 350)

**支点属性**：
- `capacity` 全部为 1（每个支点同时只允许 1 个肢体吸附）
- `snapRadius` 为 60（兜底圆形检测半径）
- 通关支点 `isVictory: true`，其余 `isVictory: false`

**产物**：6 个场景中的支点节点位置和属性配置

---

### 4.3 通关计时 + 星级评定

**需求**：记录从场景加载到通关的耗时，根据耗时评定 1-3 星，写入 localStorage 并在主菜单展示。

#### 4.3.1 计时器

**位置**：`ClimbController`

**行为**：
- 在 `start()` 或首次 `update()` 时记录开始时间：`Date.now()`
- 通关时（`_onVictory()`）计算耗时：`elapsed = (Date.now() - startTime) / 1000`（秒）
- 坠落后重试时**重置**计时器（因为调用了 `restart()` → 重新 `start()`）
- 暂停时不累积（暂不涉及暂停功能，后续 Phase 5 再考虑）

**不需要** 在 UI 上实时显示计时器。通关后在胜利弹窗中显示耗时即可。

#### 4.3.2 星级阈值

**位置**：`LevelConfig.ts` 的每个 `LevelData` 中增加字段

**新增字段**：

```typescript
interface LevelData {
    id: number;
    name: string;
    sceneName: string;
    difficulty: number;
    unlockRequirement: number;
    star3Time: number;  // 3 星时间阈值（秒），≤ 此时间获 3 星
    star2Time: number;  // 2 星时间阈值（秒），≤ 此时间获 2 星，超过则 1 星
}
```

**各关卡阈值**（根据测试调整，以下为初始值）：

| 关卡 | 3 星 (star3Time) | 2 星 (star2Time) |
|---|---|---|
| 1 | 15s | 30s |
| 2 | 18s | 35s |
| 3 | 25s | 50s |
| 4 | 30s | 60s |
| 5 | 40s | 80s |
| 6 | 50s | 100s |

**评定逻辑**：
```
elapsed ≤ star3Time → ★★★ (3 星)
elapsed ≤ star2Time → ★★☆ (2 星)
elapsed >  star2Time → ★☆☆ (1 星)
```

#### 4.3.3 星级持久化

**Storage key**：`'climbing_level_stars'`

**存储格式**：JSON 字符串 `'{"1":3,"2":2,"3":1,"4":0,"5":0,"6":0}'`
- key = 关卡 ID（字符串）
- value = 获得星数（0 = 未通关 / 无星级）
- 只有**高于**已存储星数时才写入（保留最佳成绩）

**新增函数**（`LevelConfig.ts`）：
- `getLevelStars(levelId)`：返回该关已获星数（0-3）
- `setLevelStars(levelId, stars)`：写入星级（仅当 stars > 当前值）
- `getTotalStars()`：返回总星数（用于统计展示）

#### 4.3.4 胜利弹窗展示

**位置**：`victoryPanel` 节点（现有）

**需要新增的子节点**：
- `TimeLabel`：显示 "通关耗时：12.5 秒"
- `StarsDisplay`：显示 ★★★ / ★★☆ / ★☆☆

**行为**：
- `_onVictory()` 中计算星级后，更新这两个 Label 的文本
- 通关时调用 `setLevelStars(this.currentLevelId, stars)` 保存

#### 4.3.5 主菜单展示

**位置**：`HomeUI.ts` 的卡片构建逻辑

**修改点**：
- 替换现有的 `StarsLabel`（难度展示 `★☆☆`）为**玩家实际星级**
- 未通关的关卡：显示灰色 "☆☆☆" 或 "未通关"
- 已通关的关卡：显示实际星数（如 "★★☆"），并附上最佳时间

**方案**：
- `StarsLabel` 的 `string` 由 `getDifficultyStars()` 改为 `getPlayerStarsDisplay()`
- `getPlayerStarsDisplay(levelId)`：返回 `'★★★'` / `'★★☆'` / `'★☆☆'` / `'☆☆☆'`

#### 4.3.6 关卡选择流程变更

**当前**：点击已解锁卡片 → 直接进入游戏

**期望**：点击已解锁卡片 → 弹出关卡详情面板（显示关卡名、难度、最佳时间、最佳星级）→ 点击「开始挑战」按钮 → 进入游戏

**新建预制体**：`LevelDetailPanel`（关卡详情弹窗）
- 关卡名 (Label)
- 难度星级 (Label)
- 最佳成绩：时间 + 星级 (Label)
- 「开始挑战」按钮
- 「关闭」按钮

> **注意**：如果时间紧张，此弹窗可以放到 Phase 3 做。Phase 2 至少保证星级能正确计算、存储和展示在卡片网格上。

---

### 4.4 体力手脚差异化

**需求**：手部拖拽消耗 100% 体力（25/s），脚部拖拽消耗 50% 体力（12.5/s）。增加策略深度——玩家可以优先用脚支撑来节省体力。

**位置**：`ClimbController.update()` 中的体力消耗逻辑

**修改逻辑**（替换现有的单一 `_activeHandler` 检测）：

```
遍历 _handlers：
  ├─ 如果 handler.isDragging：
  │   ├─ 如果是左手或右手 → drainRate += STAMINA_DRAIN_RATE        (25/s)
  │   └─ 如果是左脚或右脚 → drainRate += STAMINA_DRAIN_RATE × 0.5  (12.5/s)
  └─ 不在拖拽 → 不计入

如果 drainRate > 0：
  stamina -= drainRate × dt
否则：
  stamina = min(MAX_STAMINA, stamina + STAMINA_RECOVERY_RATE × dt)
```

**注意事项**：
- 当前体力消耗逻辑仅在 `_activeHandler` 非空时消耗（即只有一个肢体在拖拽）。手脚差异化需要改为遍历所有 handler 检查 `isDragging` 状态。虽然当前交互设计是单肢体拖拽，但逻辑上更健壮。
- 体力恢复逻辑保持不变（没有任何肢体拖拽时恢复）。

---

### 4.5 清理调试日志

**需求**：移除开发阶段的 `console.log` 输出。保留 `console.warn` 和 `console.error`。

**涉及文件**：

| 文件 | 需清理的 log |
|---|---|
| `ClimbController.ts` | stamina 日志、beginDrag/endDrag 日志、坠落日志、通关日志、game over 日志（约 8 处） |
| `HomeUI.ts` | 锁定关卡点击日志、场景加载日志（2 处） |
| `GameUI.ts` | 按钮点击日志（2 处） |
| `StaminaRing.ts` | fillSprite 配置日志、警告日志（2 处） |

**处理方式**：
- `console.log(...)` → 删除
- `console.warn(...)` → 保留（如 Camera not found 的警告）
- 不需要添加条件编译或日志开关（在微信小游戏环境下 `console.log` 也会输出，影响性能）

**保留**：
- `ClimbController.ts` 中的 `console.warn('[ClimbController] Camera not found — falling back to manual conversion')`

---

## 5. Phase 3 — 体验打磨

> **优先级：高** | 预计工时：2 周

### 5.1 音频系统

**需求**：为游戏添加完整的音频反馈。

#### 5.1.1 音频素材清单

| 音频类型 | 文件名 | 说明 |
|---|---|---|
| 背景音乐 | `bgm_climb.mp3` | 循环播放，轻松/冒险风格，音量约 60% |
| 吸附音效 | `sfx_snap.mp3` | 短促清脆，肢体吸附到支点时播放 |
| 坠落音效 | `sfx_fall.mp3` | 下沉/失落感，体力归零或双手脱锚时播放 |
| 通关音效 | `sfx_victory.mp3` | 明亮欢快，3-5 秒 |
| 点击音效 | `sfx_click.mp3` | 轻触/点击感，UI 按钮点击时播放 |

**音频格式**：
- 微信小游戏支持：mp3、aac
- 建议 44.1kHz / 128kbps mp3
- 每个音效文件 < 100KB（避免包体积过大）
- BGM 建议 < 1MB（可适当压缩）

#### 5.1.2 音频管理器

**新建组件**：`AudioManager.ts`（挂载到 Canvas 或独立持久化节点）

**功能**：
- 单例模式，`persistNode` 保证场景切换不中断 BGM
- `playBGM()`：循环播放背景音乐
- `playSFX(name)`：播放音效（吸附/坠落/通关/点击）
- `setBGMVolume(v)`：设置 BGM 音量（0~1）
- `setSFXVolume(v)`：设置音效音量（0~1）
- `toggleMute()`：静音/取消静音
- 使用 Cocos `AudioSource` 组件，不依赖第三方插件

**触发点**：

| 事件 | 触发位置 | 音频 |
|---|---|---|
| 进入游戏场景 | `ClimbController.start()` | BGM 开始播放 |
| 肢体吸附到支点 | `LimbDragHandler.endDrag()` 吸附成功时 | sfx_snap |
| 体力耗尽坠落 | `ClimbController.update()` 体力归零时 | sfx_fall |
| 双手脱锚坠落 | `ClimbController.update()` 检测到双手自由时 | sfx_fall |
| 通关 | `ClimbController._onVictory()` | sfx_victory |
| 点击 UI 按钮 | `GameUI._onClick()` 和 `HomeUI._onClick()` | sfx_click |

**注意事项**：
- `AudioManager` 使用 `director.addPersistRootNode()` 在 HomeScene 和游戏场景间保持状态
- 微信小游戏环境下 `AudioSource` 需要用户交互后才能播放（微信限制），首次播放应在 `TOUCH_START` 事件中触发

#### 5.1.3 静音开关

**位置**：HomeScene 和游戏场景的右上角

**UI**：喇叭图标按钮，点击切换静音/非静音状态
- 使用 Unicode 字符或 Sprite 切换显示：🔊 / 🔇

**状态持久化**：`localStorage` key `'climbing_audio_muted'`

---

### 5.2 视觉反馈

#### 5.2.1 吸附成功粒子

**位置**：支点节点添加 `ParticleSystem2D` 子节点

**触发**：肢体吸附到支点时（`Fulcrum.snap()` 或 `LimbDragHandler.endDrag()` 吸附成功时）

**效果规格**：
- 粒子类型：圆形小点，颜色为白色/浅绿
- 发射数量：8-12 个
- 生命周期：0.3-0.5s
- 发射方向：360° 环形发射
- 速度：80-150 px/s
- 大小渐变：从 6px 缩小到 0
- 透明度渐变：255 → 0
- 不循环，单次播放后停止

#### 5.2.2 体力环低体力警告

**位置**：`StaminaRing.ts`

**触发**：体力 < 30%（即 `ratio < 0.3`）

**效果**：
- 环颜色变为红色 `#E74C3C`（正常为绿色 `#27AE60` 或当前颜色）
- 透明度脉冲动画：在两个值之间来回切换（如 255 ↔ 100）
  - 使用 Cocos `tween` 或 `update` 中的 sin 函数实现
  - 周期约 0.5s
- 体力恢复到 ≥ 30% 时恢复绿色，停止脉冲

**实现方式**：
- 在 `StaminaRing.setProgress()` 中检查 ratio 并切换颜色
- 在 `StaminaRing.update()` 中实现透明度脉冲（或挂载 tween）

#### 5.2.3 坠落震屏

**位置**：`ClimbController._onFallOut()` 或 `_onFallOut()` 后的回调

**效果**：
- Camera 节点做短促的位置偏移动画
- 偏移量：±5px 随机方向，3-4 次
- 持续时间：约 0.3s
- 缓动：先快后慢（easeOut）

**实现方式**：
- 在 Camera 节点上使用 `tween(Node).by(0.05, { position: new Vec3(5, 0, 0) }).by(0.05, { position: new Vec3(-8, 0, 0) })...` 链式调用
- 不要用 `repeat`（次数可控），建议手动链式 3-4 个 by

---

### 5.3 角色动画

#### 5.3.1 吸附缓入

**位置**：`LimbDragHandler.endDrag()` 吸附成功时

**效果**：肢体从松手位置平滑过渡到支点位置（当前是瞬间吸附）

**实现**：
- 使用 `tween(node).to(0.15, { position: snapPos }, { easing: 'backOut' })`
- `backOut` 提供轻微超调再回弹的效果，手感更「Q 弹」
- 在 tween 期间，肢体保持 Kinematic 状态
- tween 完成后，记录 `_snapWorldPos`

#### 5.3.2 坠落松驰

**位置**：`ClimbController.update()` 检测到坠落时

**效果**：四肢从吸附状态释放后，关节自然下垂摆动（Box2D 物理自动处理，无需额外代码）

**检查**：确认 `forceDynamic()` 后各 RigidBody2D 正确切换到 Dynamic 模式，关节约束保留（不要删除关节）

---

### 5.4 关卡背景

**需求**：不同关卡拥有不同的视觉主题，替代当前的纯色背景 `#E8D5B7`。

**方案**：
- 在每关场景中添加 `Background` 节点（Sprite），设置不同的背景图
- 或者用 Camera backgroundColor 直接修改背景色

**各关主题**：

| 关卡 | 主题 | 背景色 | 可选装饰 |
|---|---|---|---|
| 1 | 训练墙 | `#E8D5B7` (暖浅棕，保留原色) | 无 |
| 2 | 岩壁 | `#C4A882` (砂岩色) | 岩石纹理 Sprite 叠加 |
| 3 | 悬崖 | `#A0A0A0` (灰色岩壁) | 竖向裂缝线条 |
| 4 | 峭壁 | `#8B7355` (深棕) | 苔藓绿色点缀 |
| 5 | 雪山 | `#D0D8E0` (蓝灰) | 白色雪花粒子（ParticleSystem2D） |
| 6 | 火山 | `#4A3728` (暗棕) | 红色光晕点缀 |

**素材来源**：
- 优先使用 Cocos 内置绘图（Graphics/Sprites 组合），不依赖外部图片
- 如使用外部图片，控制在 PNG 格式，单张 < 50KB

---

## 6. Phase 4 — 微信小游戏适配

> **优先级：高** | 预计工时：2 周

### 6.1 项目构建配置

**构建参数**：
- 平台：微信小游戏 (WeChat Mini Game)
- AppID：需要在微信公众平台注册小游戏后获取
- 主包大小限制：4MB（超出需分包）
- 分包策略：
  - 主包：核心脚本 + 前 2 关资源
  - 分包 A：关卡 3-4 资源
  - 分包 B：关卡 5-6 资源

**Cocos Creator 操作**：
1. 菜单 → 构建发布 → 选择「微信小游戏」
2. 填入 AppID
3. 勾选「MD5 Cache」
4. 在「功能配置」中配置分包

**验证**：构建后在微信开发者工具中打开，检查：
- [ ] 编译无报错
- [ ] 所有场景可正常加载
- [ ] 触摸交互正常
- [ ] localStorage 读写正常
- [ ] 包体积在 4MB 以内

### 6.2 微信登录 + 用户信息

**接口**：
- `wx.login()` → 获取临时 code
- `wx.getUserInfo()` / `wx.getUserProfile()` → 获取头像、昵称
- `wx.createUserInfoButton()` → 微信小游戏推荐方式：创建原生授权按钮

**实现方式**：

**新建组件**：`WechatAuth.ts`（挂载到 HomeScene 的 Canvas）

**功能**：
- 首次进入游戏时，在 HomeScene 左上角显示用户头像和昵称
- 使用 `wx.createUserInfoButton()` 创建微信原生授权按钮
- 获取用户信息后，用头像 URL 加载远程图片显示
- 头像为圆形裁剪，直径约 50px
- 昵称显示在头像右侧

**注意事项**：
- `wx.getUserInfo` 在较新版本的微信中需要用户主动点击按钮触发，不能静默调用
- 如果用户拒绝授权，游戏功能不受影响（仅不显示头像）
- 获取到的用户信息不存储在服务器，仅本地展示

### 6.3 分享功能

**需求**：通关后可通过分享卡片邀请好友。

**位置**：胜利弹窗中增加「分享」按钮

**接口**：
- `wx.shareAppMessage()` — 分享到聊天
- `wx.onShareAppMessage()` — 监听分享事件
- `wx.showShareMenu()` — 显示分享按钮

**分享内容**：
- 标题：`「我 {耗时} 秒通关了{关卡名}，获得 {星级} 星！你能比我更快吗？」`
- 图片：自动截取当前画面（`canvas.toTempFilePath()`或使用默认分享图）
- query 参数：`levelId=1&fromShare=1`（好友点击分享卡片进入后可识别）

**按钮**：在胜利弹窗中增加文本为「分享给好友」的 Button

### 6.4 好友排行榜

**需求**：主菜单可查看好友通关时间排名。

**依赖**：
- `wx.setUserCloudStorage()` 上传通关数据
- 开放数据域 (Open Data Context) 渲染排行榜 Canvas
- 主域通过 `sharedCanvas` 获取排行榜纹理

**上传时机**：每次通关后，上传该关的最佳时间到云存储
```
wx.setUserCloudStorage({
    KVDataList: [{
        key: `level_${levelId}_best_time`,
        value: bestTime.toString()
    }]
})
```

**展示**：HomeScene 中每个关卡详情弹窗的「排行榜」标签页
- 用 `List` + `ScrollView` 展示好友排名
- 每行：排名、头像、昵称、最佳时间、星级

**实施复杂度**：高（涉及开放数据域和主域通信、Canvas 共享纹理）

> **建议**：如果工时不充足，排行榜可推迟到后续版本，Phase 4 仅实现分享功能。

### 6.5 激励视频广告

**需求**：体力耗尽后看广告恢复 50% 体力（每关限 1 次）。

**接口**：`wx.createRewardedVideoAd({ adUnitId })`

**位置**：坠落弹窗中增加「看广告恢复体力」按钮

**流程**：
```
体力耗尽 → 坠落弹窗弹出
  ├─ 「重新开始」→ restart()
  └─ 「看广告恢复体力」→ 播放激励视频
        ├─ 用户完整观看 → stamina += 50，_gameOver = false，继续游戏
        └─ 用户中途关闭 → 无恢复，保持坠落弹窗
```

**限制**：
- 每关仅限 1 次（用实例变量 `_adUsed: boolean` 跟踪，restart 时重置）
- 如广告加载失败，隐藏该按钮（避免点击无反应）

**adUnitId**：需在微信公众平台 → 流量主 → 广告管理 中创建激励视频广告位后获取

---

## 7. Phase 5 — 新手引导 & 留存

> **优先级：中** | 预计工时：1 周

### 7.1 第 1 关引导教程

**触发条件**：`getLastCompletedLevel() === 0`（玩家从未通关过任何关卡）

**引导步骤**（5 步线性流程）：

```
Step 1: 介绍目标
  - 半透明黑色遮罩（全屏 50% 透明度）
  - 高亮通关支点（黄色，放大约 1.2x，移除遮罩在该区域的范围）
  - 箭头指向通关支点
  - 文字：「爬到黄色支点就能通关！」
  - 点击任意位置 → 下一步

Step 2: 拖拽教学
  - 高亮左手（发光效果或脉冲缩放）
  - 箭头指向左手
  - 文字：「拖拽左手到绿色支点上」
  - 等待玩家完成拖拽 + 吸附 → 自动进入下一步
  （监听 LeftHand 的 LimbDragHandler isSnapped 状态）

Step 3: 移动身体
  - 如果身体没有明显动作，显示提示
  - 文字：「很好！现在拖拽另一只手或脚继续向上」
  - 等待玩家完成第二次吸附 → 自动进入下一步

Step 4: 体力提示
  - 高亮体力环（右上角）
  - 文字：「这是体力值，拖拽会消耗体力，休息会恢复」
  - 点击任意位置 → 下一步

Step 5: 通关庆祝
  - 移除所有引导 UI
  - 文字：「准备好了吗？去征服顶峰吧！」
  - 2 秒后自动消失
```

**技术方案**：

**新建组件**：`TutorialGuide.ts`（挂载到 scene.scene 的 Canvas）

**UI 元素**（代码创建或预制体）：
- `MaskLayer`：全屏半透明黑色节点
- `HighlightCutout`：高亮区域的「镂空」效果（通过 Graphics 组件画带孔的矩形）
- `Arrow`：箭头 Sprite，指向目标（可用 Unicode ▲ 或简单三角形 Sprite）
- `TipLabel`：文字提示
- `ClickArea`：点击继续的透明区域

**状态机**：`currentStep: number` (0-4)，按条件推进
- Step 1, 4：点击推进
- Step 2, 3：监听吸附事件推进

**条件**：仅在 `currentLevelId === 1` 且 `getLastCompletedLevel() === 0` 时启动。

### 7.2 暂停功能

**位置**：游戏场景右上角（与体力环同侧）

**UI**：暂停按钮（⏸ 图标），点击后弹出暂停弹窗

**暂停弹窗**：
- 「继续游戏」按钮 → 关闭弹窗，`director.resume()`
- 「重新开始」按钮 → `ClimbController.restart()`，关闭弹窗
- 「返回首页」按钮 → `director.loadScene('HomeScene')`

**实现**：
- 暂停：`director.pause()` — 冻结所有物理、动画、定时器
- 恢复：`director.resume()`
- 暂停时按钮仍可响应（UI 层不受 `director.pause()` 影响，但需确认）

### 7.3 设置弹窗

**位置**：HomeScene 和游戏场景中（齿轮图标 ⚙️ 按钮）

**内容**：
- 音乐开关（Toggle / CheckBox）
- 音效开关（Toggle / CheckBox）
- 清空进度按钮（红色文字：「重置所有进度」，点击二次确认弹窗）
- 版本号：「v1.0.0」

**清空进度**：
- `sys.localStorage.removeItem('climbing_last_completed_level')`
- `sys.localStorage.removeItem('climbing_level_stars')`
- 二次确认弹窗：「确定要清空所有关卡进度和星级记录吗？此操作不可撤销。」
- 清空后刷新 HomeUI 卡片状态

### 7.4 数据统计面板

**位置**：HomeScene 底部或设置弹窗中

**统计指标**：
- 总游戏次数（进入场景次数）
- 总通关次数
- 总坠落次数
- 总游玩时间（累计）
- 各关最快通关时间

**存储位置**：`localStorage` key `'climbing_stats'`

**数据格式**：
```json
{
    "totalGames": 42,
    "totalVictories": 15,
    "totalFalls": 27,
    "totalPlayTimeSeconds": 1840,
    "levelBestTimes": { "1": 12.5, "2": 22.3 }
}
```

**埋点**：
- `totalGames`：`ClimbController.start()` 中 +1
- `totalVictories`：`ClimbController._onVictory()` 中 +1
- `totalFalls`：`ClimbController._onFallOut()` 中 +1
- `totalPlayTimeSeconds`：每次 `restart()` 或场景退出时累加本次游戏时间
- `levelBestTimes`：与星级存储同步更新

**展示**：在设置弹窗中增加「数据统计」标签页或独立小面板

> **优先级提示**：如果时间紧张，此模块可放到 Phase 6。

---

## 8. Phase 6 — 玩法扩展（可选）

> **优先级：低** | 视用户反馈决定是否开发

### 8.1 限时挑战模式

- 60 秒无限攀登
- 支点随机生成（在有效区域随机 X/Y 坐标）
- 记录最高到达的 Y 坐标
- 通关支点随机移动

### 8.2 可破坏支点

- `Fulcrum` 已预留 `capacity` 属性
- 新增属性 `breakAfterSeconds: number`（默认 0 = 不可破坏）
- 吸附后开始倒计时，归零支点破碎（节点 deactivate + 释放吸附肢体）
- 增加紧迫感和快速决策

### 8.3 道具系统

| 道具 | 效果 | 使用方式 |
|---|---|---|
| 体力药水 | 恢复 50% 体力 | 点击使用，每关限 1 次 |
| 镁粉袋 | 拖拽消耗 -50%，持续 10s | 点击使用，每关限 1 次 |
| 安全绳 | 坠落时自动触发，恢复最近吸附状态 | 被动触发，每关限 1 次 |

### 8.4 每日挑战

- 每日随机路线（支点位置随机种子来自日期）
- 全球排名（基于微信云开发）
- 连续挑战天数记录
- 增加日活和留存

---

## 9. 附录

### 9.1 localStorage Key 汇总

| Key | 类型 | 说明 |
|---|---|---|
| `climbing_last_completed_level` | number | 最高通关关卡 ID |
| `climbing_level_stars` | JSON | 每关最佳星数 `{"1":3,"2":2,...}` |
| `climbing_stats` | JSON | 数据统计 |
| `climbing_audio_muted` | boolean | 静音状态 |
| `climbing_tutorial_done` | boolean | 是否已完成新手引导 |

### 9.2 颜色常量

| 用途 | 色值 | 说明 |
|---|---|---|
| 主背景 | `#E8D5B7` | 暖浅棕（训练墙） |
| 角色皮肤 | `#D4A574` | 浅棕 |
| 躯干衣服 | `#C0395C` | 玫红 |
| 普通支点 | `#5D8A5E` | 绿色水滴 |
| 通关支点 | `#E8C547` | 黄色椭圆 |
| 体力环 | `#27AE60` | 绿色（正常），`#E74C3C` 红色（警告） |
| 文字 | `#503C28` | 深棕 |
| 锁定 | `#969696` | 灰色 |

### 9.3 设计分辨率适配

- 设计分辨率：1280 × 720（横屏）
- 适配策略：`Fit Height`（保持高度不变，宽度自适应裁剪）
- 微信小游戏屏幕一般为 750×1334（竖屏），横屏游戏需设置为 `displayMode: 'landscape'`
- `screen.orientation` 在微信侧需配置 `pageOrientation: 'landscape'`

### 9.4 微信小游戏配置 (game.json)

```json
{
    "deviceOrientation": "landscape",
    "showStatusBar": false,
    "networkTimeout": {
        "request": 10000
    },
    "plugins": {},
    "subpackages": []
}
```

---

## 文档变更记录

| 版本 | 日期 | 变更内容 |
|---|---|---|
| v1.0 | 2026-05-08 | 初始设计文档（核心玩法） |
| v2.0 | 2026-06-02 | 完整 PRD：新增 Phase 2-6 详细需求、架构审计、关卡参数、星级评定、音频、微信适配、引导系统 |

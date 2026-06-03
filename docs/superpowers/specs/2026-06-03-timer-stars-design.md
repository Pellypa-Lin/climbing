# 通关计时 + 星级评定 — 设计文档

> 日期：2026-06-03 | 对应 PRD：Section 4.3

## 概述

记录每关通关耗时，根据耗时评定 1-3 星，持久化到 localStorage，在胜利弹窗和主菜单卡片中展示。

## 数据流

```
进入关卡 → start() 记录 startTime
       ↓
游戏中拖拽攀登...
       ↓
通关 → _onVictory()
       ├── 计算 elapsed = (now - startTime) / 1000
       ├── 评定星级 (比较 star3Time / star2Time)
       ├── setLevelStars / setLevelBestTime → localStorage
       └── gameUI.showVictory(elapsed, stars)
              ├── TimeLabel = "通关耗时：X.X 秒"
              ├── StarsDisplay = "★★★"
              └── victoryPanel.active = true

返回首页 → HomeUI._refreshAllCards()
       ├── StarsLabel = getPlayerStarsDisplay(id)  // 玩家实际星级
       └── TimeLabel = "最快 X.Xs"  // 仅已通关显示
```

## 组件修改

### 1. LevelConfig.ts — 数据 + 持久化

**接口变更：**
```typescript
interface LevelData {
    // ... 现有字段
    star3Time: number;  // 新增：3 星时间阈值（秒）
    star2Time: number;  // 新增：2 星时间阈值（秒）
}
```

**阈值表：**

| 关卡 | star3Time | star2Time |
|------|-----------|-----------|
| 1 | 15s | 30s |
| 2 | 18s | 35s |
| 3 | 25s | 50s |
| 4 | 30s | 60s |
| 5 | 40s | 80s |
| 6 | 50s | 100s |

**新增 Storage Key：**
- `climbing_level_stars` — `{"1":3,"2":2,...}`
- `climbing_level_times` — `{"1":12.5,"2":22.3,...}`

**新增函数：**
- `getLevelStars(levelId): number` — 0-3
- `setLevelStars(levelId, stars): void` — 仅当更高时写入
- `getLevelBestTime(levelId): number` — 秒数，未通关返回 0
- `setLevelBestTime(levelId, time): void` — 仅当更低（或首次）时写入
- `getPlayerStarsDisplay(levelId): string` — "★★★" / "★★☆" / "★☆☆" / "☆☆☆"
- `getTotalStars(): number` — 总和

### 2. ClimbController.ts — 计时 + 星级计算

**新增属性：**
- `@property gameUI: GameUI | null` — GameUI 引用
- `_startTime: number`

**修改方法：**
- `start()`: 记录 `_startTime = Date.now()`
- `_onVictory()`: 计算 elapsed → 查询阈值 → 评定星级 → 持久化 → `gameUI.showVictory(elapsed, stars)`
- `restart()`: 重置 `_startTime = Date.now()`

### 3. GameUI.ts — 胜利弹窗内容

**新增方法：**
- `showVictory(elapsed: number, stars: number): void`
  - 更新 victoryPanel 下 TimeLabel / StarsDisplay 子节点
  - 显示 victoryPanel

### 4. HomeUI.ts — 卡片星级展示

**CardEntry 新增字段：**
- `starsNode: Node`
- `timeNode: Node`

**修改：**
- `_buildCards()`: StarsLabel 初始值改为玩家实际星级；新增 TimeLabel（18pt 灰色）
- `_refreshAllCards()`: 刷新时更新 StarsLabel 和 TimeLabel

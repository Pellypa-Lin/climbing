# Climbing Core Gameplay Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement Phase 1 core gameplay for a puzzle-style climbing game: drag-based limb control with hold snapping, Box2D physics joints, stamina system, and two-hand fall rule.

**Architecture:** Five TypeScript components for Cocos Creator 3.8.8. GameConfig holds constants. HoldPoint marks climbable anchors. LimbDragHandler manages touch drag + snap-to-hold + DistanceJoint2D creation per limb. BodyPhysics manages Torso RigidBody2D and internal limb joints. ClimbController orchestrates stamina, anchored-limb tracking, and fall detection each frame.

**Tech Stack:** Cocos Creator 3.8.8, TypeScript, Box2D Physics2D (RigidBody2D, DistanceJoint2D, Collider2D)

**Physics Model:** Torso = Dynamic RigidBody2D. Each Hand/Foot = Kinematic RigidBody2D. Each Hold = Static RigidBody2D. Internal DistanceJoint2D between Torso ↔ each Hand/Foot (fixed limb length). Hold joints = DistanceJoint2D between Hand/Foot RigidBody2D ↔ Hold RigidBody2D, created/destroyed on snap/release.

**Key constraint:** Both hands must never be simultaneously unanchored (two-hand rule). Stamina drains during drag, recovers when still + at least one hand anchored.

---

### Task 1: GameConfig.ts — Constants

**Files:**
- Create: `assets/scripts/GameConfig.ts`

- [ ] **Step 1: Write GameConfig.ts**

```typescript
// assets/scripts/GameConfig.ts

import { _decorator } from 'cc';
const { ccclass } = _decorator;

@ccclass('GameConfig')
export class GameConfig {
    // Stamina
    static readonly MAX_STAMINA: number = 100;
    static readonly STAMINA_DRAIN_RATE: number = 25;      // per second while dragging
    static readonly STAMINA_RECOVERY_RATE: number = 30;   // per second while resting & anchored

    // Physics
    static readonly SNAP_RADIUS: number = 80;             // px, max distance for snap-to-hold
    static readonly BREAK_FORCE: number = 2000;           // reactionForce threshold to break joint
    static readonly LIMB_REACH: number = 250;             // px, max drag distance from torso
    static readonly TORSO_MASS: number = 10;
    static readonly TORSO_GRAVITY_SCALE: number = 3.0;
    static readonly LIMB_JOINT_LENGTH: number = 80;       // internal joint: torso-to-hand/foot
    static readonly LIMB_JOINT_LENGTH_LEG: number = 90;   // legs slightly longer

    // Timing
    static readonly STABILITY_CHECK_INTERVAL: number = 0.1;
}
```

- [ ] **Step 2: Verify file exists**

Run: `ls -la assets/scripts/GameConfig.ts`
Expected: file exists

---

### Task 2: HoldPoint.ts — Hold Data Component

**Files:**
- Create: `assets/scripts/HoldPoint.ts`

- [ ] **Step 1: Write HoldPoint.ts**

```typescript
// assets/scripts/HoldPoint.ts

import { _decorator, Component, Node, Vec3 } from 'cc';
const { ccclass, property } = _decorator;

export enum HoldType {
    GREEN = 'green',
    YELLOW = 'yellow',
}

@ccclass('HoldPoint')
export class HoldPoint extends Component {
    @property({ type: String })
    holdType: HoldType = HoldType.GREEN;

    @property
    isBreakable: boolean = false;

    private _isOccupied: boolean = false;
    private _occupiedBy: Node | null = null;

    get isOccupied(): boolean {
        return this._isOccupied;
    }

    get occupiedBy(): Node | null {
        return this._occupiedBy;
    }

    getWorldPosition(): Vec3 {
        return this.node.getWorldPosition();
    }

    occupy(limbNode: Node): void {
        this._isOccupied = true;
        this._occupiedBy = limbNode;
    }

    release(): void {
        this._isOccupied = false;
        this._occupiedBy = null;
    }

    /** Distance from this hold to a given world position */
    distanceTo(worldPos: Vec3): number {
        return Vec3.distance(this.node.getWorldPosition(), worldPos);
    }
}
```

- [ ] **Step 2: Verify file exists**

Run: `ls -la assets/scripts/HoldPoint.ts`
Expected: file exists

---

### Task 3: LimbDragHandler.ts — Drag, Snap & Joint Management

**Files:**
- Create: `assets/scripts/LimbDragHandler.ts`

This is the most complex component. It handles touch input, drag movement, hold detection, snap attachment via DistanceJoint2D, and notifies ClimbController of state changes.

- [ ] **Step 1: Write LimbDragHandler.ts**

```typescript
// assets/scripts/LimbDragHandler.ts

import {
    _decorator, Component, Node, Vec2, Vec3, UITransform,
    EventTouch, RigidBody2D, ERigidBody2DType,
    DistanceJoint2D, CircleCollider2D, PhysicsSystem2D, director, Camera,
} from 'cc';
import { GameConfig } from './GameConfig';
import { HoldPoint } from './HoldPoint';

const { ccclass, property } = _decorator;

export enum LimbType {
    HAND = 'hand',
    FOOT = 'foot',
}

export enum LimbState {
    FREE = 'FREE',
    DRAGGING = 'DRAGGING',
    ATTACHED = 'ATTACHED',
}

@ccclass('LimbDragHandler')
export class LimbDragHandler extends Component {
    @property({ type: String })
    limbType: LimbType = LimbType.HAND;

    @property({ type: Node })
    torsoNode: Node | null = null;

    // Runtime state
    private _state: LimbState = LimbState.FREE;
    private _rigidBody: RigidBody2D | null = null;
    private _attachedHold: HoldPoint | null = null;
    private _holdJoint: DistanceJoint2D | null = null;
    private _internalJoint: DistanceJoint2D | null = null;
    private _defaultLocalPos: Vec3 = new Vec3();
    private _climbController: any = null;

    // Public accessors
    get state(): LimbState { return this._state; }
    get attachedHold(): HoldPoint | null { return this._attachedHold; }
    get isHand(): boolean { return this.limbType === LimbType.HAND; }

    onLoad(): void {
        this._defaultLocalPos = this.node.position.clone();

        // Ensure RigidBody2D exists (Kinematic by default)
        this._rigidBody = this.node.getComponent(RigidBody2D);
        if (!this._rigidBody) {
            this._rigidBody = this.node.addComponent(RigidBody2D);
        }
        this._rigidBody.type = ERigidBody2DType.Kinematic;
        this._rigidBody.gravityScale = 0;

        // Ensure CircleCollider2D exists
        let collider = this.node.getComponent(CircleCollider2D);
        if (!collider) {
            collider = this.node.addComponent(CircleCollider2D);
            collider.radius = 20;
        }

        // Register touch events on this node
        this.node.on(Node.EventType.TOUCH_START, this.onTouchStart, this);
        this.node.on(Node.EventType.TOUCH_MOVE, this.onTouchMove, this);
        this.node.on(Node.EventType.TOUCH_END, this.onTouchEnd, this);
        this.node.on(Node.EventType.TOUCH_CANCEL, this.onTouchEnd, this);

        // Find ClimbController on grandparent (Hand → Arm → Climber)
        const climberRoot = this.node.parent?.parent; // Hand → Arm → Climber
        if (climberRoot) {
            this._climbController = climberRoot.getComponent('ClimbController');
        }

        // Create internal joint from Torso to this limb
        this.createInternalJoint();
    }

    onDestroy(): void {
        this.node.off(Node.EventType.TOUCH_START, this.onTouchStart, this);
        this.node.off(Node.EventType.TOUCH_MOVE, this.onTouchMove, this);
        this.node.off(Node.EventType.TOUCH_END, this.onTouchEnd, this);
        this.node.off(Node.EventType.TOUCH_CANCEL, this.onTouchEnd, this);
    }

    // ---- Internal Joint (Torso ↔ Limb) ----

    private createInternalJoint(): void {
        if (!this.torsoNode || !this._rigidBody) return;

        const torsoRb = this.torsoNode.getComponent(RigidBody2D);
        if (!torsoRb) return;

        this._internalJoint = this.node.addComponent(DistanceJoint2D);
        this._internalJoint.connectedBody = torsoRb;
        this._internalJoint.maxLength = this.isHand
            ? GameConfig.LIMB_JOINT_LENGTH
            : GameConfig.LIMB_JOINT_LENGTH_LEG;
        this._internalJoint.autoCalcDistance = false;
    }

    // ---- Touch Handlers ----

    private onTouchStart(event: EventTouch): void {
        if (this._state === LimbState.ATTACHED) {
            // Detach from hold before dragging
            this.detachFromHold();
        }
        this._state = LimbState.DRAGGING;

        // Notify controller
        if (this._climbController) {
            this._climbController.onLimbDragStart(this);
        }
    }

    private onTouchMove(event: EventTouch): void {
        if (this._state !== LimbState.DRAGGING) return;

        const touchWorldPos = this.screenToWorld(event.getUILocation());
        const torsoWorldPos = this.torsoNode?.getWorldPosition() ?? this.node.parent?.getWorldPosition() ?? Vec3.ZERO;

        // Clamp to limbReach from torso
        const dir = touchWorldPos.clone().subtract(torsoWorldPos);
        if (dir.length() > GameConfig.LIMB_REACH) {
            dir.normalize().multiplyScalar(GameConfig.LIMB_REACH);
            this.node.setWorldPosition(torsoWorldPos.clone().add(dir));
        } else {
            this.node.setWorldPosition(touchWorldPos);
        }
    }

    private onTouchEnd(event: EventTouch): void {
        if (this._state !== LimbState.DRAGGING) return;

        const closestHold = this.findClosestHold();
        if (closestHold && !closestHold.isOccupied) {
            this.attachToHold(closestHold);
        } else {
            // Snap back to default position and notify controller drag ended
            this.returnToDefault();
            if (this._climbController) {
                this._climbController.onLimbDragEnd(this);
            }
        }
    }

    // ---- Hold Detection ----

    private findClosestHold(): HoldPoint | null {
        const holdsNode = director.getScene()?.getChildByName('Canvas')
            ?.getChildByName('GameWorld')
            ?.getChildByName('Holds');

        if (!holdsNode) return null;

        const myWorldPos = this.node.getWorldPosition();
        let closest: HoldPoint | null = null;
        let closestDist = GameConfig.SNAP_RADIUS;

        holdsNode.children.forEach((child) => {
            const hold = child.getComponent(HoldPoint);
            if (hold) {
                const dist = hold.distanceTo(myWorldPos);
                if (dist < closestDist) {
                    closestDist = dist;
                    closest = hold;
                }
            }
        });

        return closest;
    }

    // ---- Attach / Detach ----

    attachToHold(hold: HoldPoint): void {
        if (!this._rigidBody) return;

        const holdRb = hold.node.getComponent(RigidBody2D);
        if (!holdRb) {
            // Add Static RigidBody2D to hold if missing
            const rb = hold.node.addComponent(RigidBody2D);
            rb.type = ERigidBody2DType.Static;
        }

        const actualHoldRb = hold.node.getComponent(RigidBody2D)!;

        // Create DistanceJoint2D connecting limb to hold
        this._holdJoint = this.node.addComponent(DistanceJoint2D);
        this._holdJoint.connectedBody = actualHoldRb;
        this._holdJoint.maxLength = 2; // very short — limb is pinned to hold
        this._holdJoint.autoCalcDistance = true;

        this._attachedHold = hold;
        this._state = LimbState.ATTACHED;
        hold.occupy(this.node);

        if (this._climbController) {
            this._climbController.onLimbAttached(this, hold);
        }
    }

    detachFromHold(): void {
        if (this._holdJoint) {
            this._holdJoint.destroy();
            this._holdJoint = null;
        }

        if (this._attachedHold) {
            this._attachedHold.release();
            this._attachedHold = null;
        }

        if (this._climbController) {
            this._climbController.onLimbDetached(this);
        }
    }

    breakJoint(): void {
        // Called by ClimbController when reactionForce exceeds threshold
        if (this._state !== LimbState.ATTACHED) return;
        this.detachFromHold();
        this.returnToDefault();
    }

    // ---- Helpers ----

    private returnToDefault(): void {
        this._state = LimbState.FREE;
        // Return hand/foot to its default local position
        this.node.setPosition(this._defaultLocalPos);
    }

    private screenToWorld(screenPos: Vec2): Vec3 {
        const camera = Camera.main;
        if (!camera) return new Vec3(screenPos.x, screenPos.y, 0);
        // Use Camera's built-in screenToWorld for accurate conversion
        return camera.screenToWorld(new Vec3(screenPos.x, screenPos.y, 0));
    }

    /** Get the world position of this limb */
    getWorldPosition(): Vec3 {
        return this.node.getWorldPosition();
    }

    /** Get the reaction force on the hold joint */
    getHoldJointReactionForce(): number {
        if (!this._holdJoint) return 0;
        return (this._holdJoint as any).reactionForce?.length() ?? 0;
    }

    /** Forcefully destroy all joints and reset (for fall) */
    forceReset(): void {
        if (this._holdJoint) {
            this._holdJoint.destroy();
            this._holdJoint = null;
        }
        if (this._attachedHold) {
            this._attachedHold.release();
            this._attachedHold = null;
        }
        this._state = LimbState.FREE;
        this.node.setPosition(this._defaultLocalPos);
    }
}
```

- [ ] **Step 2: Verify**

Run: `wc -l assets/scripts/LimbDragHandler.ts`
Expected: > 150 lines (substantial component)

---

### Task 4: BodyPhysics.ts — Torso Physics Manager

**Files:**
- Create: `assets/scripts/BodyPhysics.ts`

- [ ] **Step 1: Write BodyPhysics.ts**

```typescript
// assets/scripts/BodyPhysics.ts

import { _decorator, Component, RigidBody2D, ERigidBody2DType, BoxCollider2D } from 'cc';
import { GameConfig } from './GameConfig';

const { ccclass } = _decorator;

@ccclass('BodyPhysics')
export class BodyPhysics extends Component {
    private _rigidBody: RigidBody2D | null = null;
    private _isKinematic: boolean = false;

    onLoad(): void {
        this._rigidBody = this.node.getComponent(RigidBody2D);
        if (!this._rigidBody) {
            this._rigidBody = this.node.addComponent(RigidBody2D);
        }

        // Configure torso physics
        this._rigidBody.type = ERigidBody2DType.Dynamic;
        this._rigidBody.gravityScale = GameConfig.TORSO_GRAVITY_SCALE;
        this._rigidBody.linearDamping = 0.5;
        this._rigidBody.angularDamping = 1.0;
        this._rigidBody.fixedRotation = true; // Don't rotate the torso

        // Ensure collider
        let collider = this.node.getComponent(BoxCollider2D);
        if (!collider) {
            collider = this.node.addComponent(BoxCollider2D);
            collider.size.width = 16;
            collider.size.height = 45;
        }
    }

    setKinematic(kinematic: boolean): void {
        if (!this._rigidBody) return;
        this._isKinematic = kinematic;
        this._rigidBody.type = kinematic
            ? ERigidBody2DType.Kinematic
            : ERigidBody2DType.Dynamic;

        if (kinematic) {
            this._rigidBody.linearVelocity.set(0, 0);
        }
    }

    get rigidBody(): RigidBody2D | null {
        return this._rigidBody;
    }

    getWorldPosition(): { x: number; y: number } {
        const wp = this.node.getWorldPosition();
        return { x: wp.x, y: wp.y };
    }

    /** Reset torso to a given position and kinematic state */
    reset(position: { x: number; y: number }): void {
        this.node.setPosition(position.x, position.y, 0);
        this._rigidBody!.type = ERigidBody2DType.Dynamic;
        this._rigidBody!.linearVelocity.set(0, 0);
        this._rigidBody!.angularVelocity = 0;
    }
}
```

- [ ] **Step 2: Verify**

Run: `ls -la assets/scripts/BodyPhysics.ts`
Expected: file exists

---

### Task 5: ClimbController.ts — Global Game Controller

**Files:**
- Create: `assets/scripts/ClimbController.ts`

This is the orchestrator: stamina management, anchored-limb tracking, fall detection, and level reset.

- [ ] **Step 1: Write ClimbController.ts**

```typescript
// assets/scripts/ClimbController.ts

import { _decorator, Component, Node, RigidBody2D, director, Vec3 } from 'cc';
import { GameConfig } from './GameConfig';
import { LimbDragHandler, LimbType } from './LimbDragHandler';
import { HoldPoint } from './HoldPoint';
import { BodyPhysics } from './BodyPhysics';

const { ccclass, property } = _decorator;

@ccclass('ClimbController')
export class ClimbController extends Component {
    @property
    stamina: number = GameConfig.MAX_STAMINA;

    @property({ type: Node })
    torsoNode: Node | null = null;

    // State tracking
    private _anchoredHands: LimbDragHandler[] = [];
    private _anchoredFeet: LimbDragHandler[] = [];
    private _allLimbs: LimbDragHandler[] = [];
    private _isDragging: boolean = false;
    private _isFalling: boolean = false;
    private _bodyPhysics: BodyPhysics | null = null;
    private _startPosition: Vec3 = new Vec3();

    onLoad(): void {
        if (this.torsoNode) {
            this._bodyPhysics = this.torsoNode.getComponent(BodyPhysics);
            this._startPosition = this.torsoNode.position.clone();
        }

        // Collect all limb handlers from children
        this.collectLimbs();
    }

    start(): void {
        this.stamina = GameConfig.MAX_STAMINA;
    }

    update(dt: number): void {
        if (this._isFalling) return;

        // 1. Stamina update
        this.updateStamina(dt);

        // 2. Fall detection
        this.checkFallConditions();
    }

    // ---- Stamina ----

    private updateStamina(dt: number): void {
        if (this._isDragging) {
            this.stamina -= GameConfig.STAMINA_DRAIN_RATE * dt;
        } else if (this._anchoredHands.length >= 1) {
            this.stamina += GameConfig.STAMINA_RECOVERY_RATE * dt;
        }

        this.stamina = Math.max(0, Math.min(GameConfig.MAX_STAMINA, this.stamina));
    }

    // ---- Fall Detection ----

    private checkFallConditions(): void {
        // Condition 1: Stamina exhausted
        if (this.stamina <= 0) {
            this.triggerFall('耐力耗尽');
            return;
        }

        // Condition 2: Both hands free (and not currently dragging)
        if (this._anchoredHands.length === 0 && !this._isDragging) {
            this.triggerFall('双手脱离支点');
            return;
        }
    }

    triggerFall(reason: string): void {
        if (this._isFalling) return;
        this._isFalling = true;

        console.log(`[ClimbController] 坠落! 原因: ${reason}`);

        // Destroy all hold joints on all limbs
        this._allLimbs.forEach((limb) => {
            limb.forceReset();
        });

        // Let torso fall freely
        if (this._bodyPhysics) {
            this._bodyPhysics.setKinematic(false);
        }

        // Schedule reset after short delay
        this.scheduleOnce(() => {
            this.resetLevel();
        }, 1.5);
    }

    resetLevel(): void {
        this._isFalling = false;
        this.stamina = GameConfig.MAX_STAMINA;
        this._isDragging = false;
        this._anchoredHands = [];
        this._anchoredFeet = [];

        // Reset all limbs
        this._allLimbs.forEach((limb) => {
            limb.forceReset();
        });

        // Reset torso to start position
        if (this._bodyPhysics) {
            this._bodyPhysics.reset({
                x: this._startPosition.x,
                y: this._startPosition.y,
            });
        }

        console.log('[ClimbController] 关卡已重置');
    }

    // ---- Callbacks from LimbDragHandler ----

    onLimbDragStart(limb: LimbDragHandler): void {
        this._isDragging = true;

        // Remove from anchored list if it was attached
        this.removeFromAnchored(limb);
        if (limb.isHand) {
            limb.detachFromHold();
        }
    }

    onLimbAttached(limb: LimbDragHandler, hold: HoldPoint): void {
        this._isDragging = false;
        this.addToAnchored(limb);
    }

    onLimbDetached(limb: LimbDragHandler): void {
        this.removeFromAnchored(limb);
    }

    onLimbDragEnd(limb: LimbDragHandler): void {
        // Drag ended without attaching — stop stamina drain
        this._isDragging = false;
    }

    // ---- Helpers ----

    private addToAnchored(limb: LimbDragHandler): void {
        if (limb.isHand) {
            if (!this._anchoredHands.includes(limb)) {
                this._anchoredHands.push(limb);
            }
        } else {
            if (!this._anchoredFeet.includes(limb)) {
                this._anchoredFeet.push(limb);
            }
        }
    }

    private removeFromAnchored(limb: LimbDragHandler): void {
        if (limb.isHand) {
            const idx = this._anchoredHands.indexOf(limb);
            if (idx >= 0) this._anchoredHands.splice(idx, 1);
        } else {
            const idx = this._anchoredFeet.indexOf(limb);
            if (idx >= 0) this._anchoredFeet.splice(idx, 1);
        }
    }

    private collectLimbs(): void {
        this._allLimbs = [];
        this.node.getComponentsInChildren(LimbDragHandler).forEach((h) => {
            this._allLimbs.push(h);
            // Set torso reference
            if (this.torsoNode && !h.torsoNode) {
                h.torsoNode = this.torsoNode;
            }
        });
    }

    // ---- Public accessors for UI ----

    getStaminaRatio(): number {
        return this.stamina / GameConfig.MAX_STAMINA;
    }

    getAnchoredHandCount(): number {
        return this._anchoredHands.length;
    }

    getAnchoredFootCount(): number {
        return this._anchoredFeet.length;
    }

    get isFalling(): boolean {
        return this._isFalling;
    }
}
```

- [ ] **Step 2: Verify**

Run: `wc -l assets/scripts/ClimbController.ts`
Expected: > 120 lines

---

### Task 6: Editor Configuration Guide

This task documents the exact steps to set up the scene in Cocos Creator Editor.

- [ ] **Step 1: Review scene setup checklist**

```
Cocos Creator 编辑器配置步骤：

A. 项目设置:
   1. 打开 Project Settings → Physics 2D
   2. Gravity: (0, -300) [增大重力使解谜有压力]
   3. 勾选 Physics2D Enabled
   4. 设置碰撞矩阵: UI layer 不与 Physics layer 碰撞 (或全部允许)

B. 场景背景:
   1. 打开默认场景 (或新建 GameScene)
   2. 选中 Camera 节点
   3. 在属性面板中设置 ClearFlags = SOLID_COLOR
   4. Color 设置为 #E8D5B7 (暖浅棕)

C. 创建节点层级:

   1. Canvas 下创建空节点 → 命名 "GameWorld"

   2. GameWorld 下创建空节点 → 命名 "Holds"
      - 在 Holds 下创建支点子节点:
        每个支点节点:
        - 命名: Hold_01, Hold_02, ...
        - 添加 HoldPoint 组件 (拖拽 assets/scripts/HoldPoint.ts)
        - 添加 CircleCollider2D: isSensor = true, radius = 30
        - 添加 RigidBody2D (自动或在 HoldPoint.attachToHold 时添加)
        - 添加 Sprite: 使用 Graphics 绘制的绿色水滴或黄色椭圆
          [暂时可用不同颜色的 placeholder Sprite 代替]
        - 合理摆放支点位置，形成攀岩路线

   3. GameWorld 下创建空节点 → 命名 "Climber"
      - 添加 ClimbController 组件 (拖拽 assets/scripts/ClimbController.ts)

   4. Climber 下创建节点 → 命名 "Torso"
      - 添加 BodyPhysics 组件 (拖拽 assets/scripts/BodyPhysics.ts)
      - RigidBody2D 会自动添加 (Dynamic, gravityScale=3.0, mass=10)
      - BoxCollider2D 会自动添加 (size: 16x45)
      - 添加 Sprite: 玫红色矩形 + 底部黑色矩形 (短裤)
      - Position: (0, 200, 0) [攀岩墙中部]

   5. 创建四肢 (重复 4 次: LeftArm, RightArm, LeftLeg, RightLeg):
      每个肢体结构:
      
      [Limb]Arm/Leg (空容器节点)
      └── [Limb]UpperArm/Thigh
          - 添加 Sprite: 浅棕色矩形条 (5-6px 宽, 40-50px 长)
          - Position: 略偏离 Torso 中心
          └── [Limb]Hand/Foot
              - 添加 LimbDragHandler 组件
              - limbType: HAND (for arm) / FOOT (for leg)
              - torsoNode: 拖拽 Torso 节点到此
              - 添加 CircleCollider2D: radius=20
              - RigidBody2D 会自动添加 (Kinematic)
              - 添加 Sprite: 浅棕色圆形 (手) / 黑色小矩形 (脚/鞋)

      建议初始位置 (相对 Climber):
      - LeftArm: (-30, 50)
      - RightArm: (30, 50)
      - LeftLeg: (-15, -30)
      - RightLeg: (15, -30)

   6. 展开内部关节 (自动):
      - 每个 Hand/Foot 的 LimbDragHandler.onLoad() 会自动创建
        DistanceJoint2D 连接到 Torso RigidBody2D

C. 运行测试:
   1. 点击 Cocos Creator 顶部的 "运行" 按钮
   2. 在浏览器预览窗口中拖拽角色的手/脚
   3. 将手拖到绿色/黄色支点附近，松手确认吸附
   4. 验证: 只留 1 手锚定，拖拽另一只手 → 双手同空时坠落
   5. 验证: 持续拖拽 4 秒 → 耐力归零坠落
```

- [ ] **Step 2: Verify scene structure with directory listing**

Run: `ls -la assets/scripts/`
Expected: 5 files (GameConfig.ts, HoldPoint.ts, LimbDragHandler.ts, BodyPhysics.ts, ClimbController.ts)

---

### Task 7: Integration Verification

Final integration check to verify everything is in place.

- [ ] **Step 1: Verify all script files exist**

Run: `ls -la /Users/pellypa/ai-project/WeixinProject/climbing/assets/scripts/`
Expected output:
```
GameConfig.ts
HoldPoint.ts
LimbDragHandler.ts
BodyPhysics.ts
ClimbController.ts
```

- [ ] **Step 2: Check for TypeScript compile errors**

In Cocos Creator Editor: Open the project, check Console for red errors. Fix any type errors.

- [ ] **Step 3: Manual gameplay verification checklist**

```
□ 打开场景，浏览器预览运行
□ 拖拽左手到绿色支点 → 吸附成功 (手固定在支点上)
□ 身体受重力影响略微下垂 (物理效果)
□ 拖拽左手离开支点 → 关节断开，手回弹
□ 左手在支点时，拖拽右手 → 正常 (仍有1手锚定)
□ 仅1手锚定时，拖拽该手离开 → 双手同空 → 坠落 (1.5s后重置)
□ 持续拖拽肢体超过4秒 → 耐力归零 → 坠落
□ 吸附到支点后不操作 → 耐力数值回升
□ 坠落重置后 → 角色回到初始位置，所有状态恢复
```

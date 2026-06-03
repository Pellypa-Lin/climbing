// assets/scripts/ClimbController.ts

import { _decorator, Component, Node, Vec2, Vec3, EventMouse, EventTouch, view, screen, Camera, UITransform, RigidBody2D, ERigidBody2DType } from 'cc';
import { LimbDragHandler } from './LimbDragHandler';
import { Fulcrum } from './Fulcrum';
import { GameConfig } from './GameConfig';
import { StaminaRing } from './StaminaRing';
import { LevelConfig, setLastCompletedLevel, setLevelStars, setLevelBestTime } from './LevelConfig';
import { applyEnginePatch } from './EnginePatch';

const { ccclass, property } = _decorator;

@ccclass('ClimbController')
export class ClimbController extends Component {
    @property({ type: Node })
    torsoNode: Node | null = null;

    @property({ type: [Node], tooltip: '支点节点列表' })
    fulcrumNodes: Node[] = [];

    @property({ tooltip: '世界坐标 Y 低于此值判定掉落' })
    fallThresholdY: number = -200;

    @property({ type: Node, tooltip: '游戏结束弹窗节点' })
    gameOverPanel: Node | null = null;

    @property({ type: Node, tooltip: '通关弹窗节点' })
    victoryPanel: Node | null = null;

    @property({ tooltip: '触摸/点击命中范围（设计分辨率像素），手机上建议 40~60' })
    touchRadius: number = 40;

    @property({ type: Node, tooltip: '体力环节点' })
    staminaRingNode: Node | null = null;

    @property({ tooltip: '当前关卡 ID（对应 LevelConfig）' })
    currentLevelId: number = 1;

    @property({ tooltip: '体力环相对头部的偏移（右上）' })
    staminaRingOffset: Vec2 = new Vec2(30, 20);

    // 运行时从 Canvas 子节点中查找 GameUI（避免与 GameUI 循环依赖）
    gameUI: any = null;

    private _handlers: LimbDragHandler[] = [];
    private _activeHandler: LimbDragHandler | null = null;
    private _camera: Camera | null = null;
    private _climberTransform: UITransform | null = null;
    private _canvasTransform: UITransform | null = null;
    private _gameOver: boolean = false;
    private _gameWon: boolean = false;
    private _falling: boolean = false;
    private _hasInteracted: boolean = false;
    private _initialStates: Map<Node, { pos: Vec3; angle: number }> = new Map();
    private _stamina: number = GameConfig.MAX_STAMINA;
    private _staminaRing: StaminaRing | null = null;
    private _headNode: Node | null = null;
    private _initialized: boolean = false;
    private _frameCount: number = 0;
    private _prevLoggedStamina: number = GameConfig.MAX_STAMINA;
    private _startTime: number = 0;

    start(): void {
        applyEnginePatch();

        const names = ['LeftHand', 'RightHand', 'LeftFoot', 'RightFoot'];
        for (const name of names) {
            const child = this.node.getChildByName(name);
            if (!child) continue;
            const handler = child.getComponent(LimbDragHandler);
            if (!handler) continue;
            handler.torsoNode = this.torsoNode;
            this._handlers.push(handler);
        }

        const canvas = this.node.parent;
        if (canvas) {
            // Cache camera and transform references
            const cameraNode = canvas.getChildByName('Camera');
            this._camera = cameraNode?.getComponent(Camera) ?? null;
            this._canvasTransform = canvas.getComponent(UITransform);
            this._climberTransform = this.node.getComponent(UITransform);

            // 运行时查找 GameUI 组件（避免循环依赖，不使用 @property）
            // 场景结构中 GameOverPanel 和 VictoryPanel 都挂载了 GameUI，
            // 只有 VictoryPanel 的子节点包含 TimeLabel
            if (!this.gameUI) {
                for (const child of canvas.children) {
                    const ui = child.getComponent('GameUI');
                    if (ui && child.getChildByName('TimeLabel')) {
                        this.gameUI = ui;
                        console.log('[ClimbController] found GameUI on node:', child.name || '(unnamed)');
                        break;
                    }
                }
            }

            if (!this._camera) {
                console.warn('[ClimbController] Camera not found — falling back to manual conversion');
            }

            canvas.on(Node.EventType.MOUSE_DOWN, this.onMouseDown, this);
            canvas.on(Node.EventType.MOUSE_MOVE, this.onMouseMove, this);
            canvas.on(Node.EventType.MOUSE_UP, this.onMouseUp, this);
            canvas.on(Node.EventType.TOUCH_START, this.onTouchStart, this);
            canvas.on(Node.EventType.TOUCH_MOVE, this.onTouchMove, this);
            canvas.on(Node.EventType.TOUCH_END, this.onTouchEnd, this);
            canvas.on(Node.EventType.TOUCH_CANCEL, this.onTouchEnd, this);
        }

        this._saveInitialState(this.node);

        // 初始化时检查各肢体是否已在支点范围内，若是则吸附
        for (const h of this._handlers) {
            h.tryInitialSnap();
        }

        // 递归查找 Head 节点（可能嵌套在 Torso 下）
        this._headNode = this._findNodeByName(this.node, 'Head');

        if (this.staminaRingNode) {
            this._staminaRing = this.staminaRingNode.getComponent(StaminaRing);
        }

        Fulcrum.onVictorySnap = (_handler: LimbDragHandler) => {
            if (this._gameWon) return;
            const leftHand = this._handlers.find(h => h.node.name === 'LeftHand');
            const rightHand = this._handlers.find(h => h.node.name === 'RightHand');
            if (leftHand?.isSnappedToVictory && rightHand?.isSnappedToVictory) {
                console.log('[victory] Both hands on victory fulcrums!');
                this._onVictory();
            }
        };

        this._startTime = Date.now();
        this._initialized = true;
    }

    onDestroy(): void {
        const canvas = this.node.parent;
        if (!canvas) return;
        canvas.off(Node.EventType.MOUSE_DOWN, this.onMouseDown, this);
        canvas.off(Node.EventType.MOUSE_MOVE, this.onMouseMove, this);
        canvas.off(Node.EventType.MOUSE_UP, this.onMouseUp, this);
        canvas.off(Node.EventType.TOUCH_START, this.onTouchStart, this);
        canvas.off(Node.EventType.TOUCH_MOVE, this.onTouchMove, this);
        canvas.off(Node.EventType.TOUCH_END, this.onTouchEnd, this);
        canvas.off(Node.EventType.TOUCH_CANCEL, this.onTouchEnd, this);
    }

    update(dt: number): void {
        if (this._gameOver || this._gameWon) return;

        // ---- Falling: no input, no stamina, just wait for Y threshold ----
        if (this._falling) {
            const trackedNode = this.torsoNode || this.node;
            const worldY = trackedNode.worldPosition.y;
            if (worldY < this.fallThresholdY) {
                this._onFallOut();
            }
            return;
        }

        // ---- Stamina ----
        if (this._activeHandler) {
            this._stamina -= GameConfig.STAMINA_DRAIN_RATE * dt;
            this._frameCount++;
            if (this._frameCount % 60 === 0) {
                const s = Math.round(this._stamina);
                if (s !== this._prevLoggedStamina) {
                    console.log(`[ClimbController] stamina: ${s}`);
                    this._prevLoggedStamina = s;
                }
            }
            if (this._stamina <= 0) {
                this._stamina = 0;
                console.log('[ClimbController] stamina depleted — falling!');
                Fulcrum.resetAll();
                for (const h of this._handlers) {
                    h.forceDynamic();
                }
                this._activeHandler = null;
                this._onFallOut();
                return;
            }
        } else {
            this._stamina = Math.min(GameConfig.MAX_STAMINA,
                this._stamina + GameConfig.STAMINA_RECOVERY_RATE * dt);
        }

        this._staminaRing?.setProgress(this._stamina / GameConfig.MAX_STAMINA);

        // 体力环跟随头部移动
        if (this.staminaRingNode && this._headNode) {
            const headWorldPos = this._headNode.worldPosition;
            const parent = this.staminaRingNode.parent;
            if (parent) {
                const ui = parent.getComponent(UITransform);
                if (ui) {
                    const localPos = new Vec3();
                    ui.convertToNodeSpaceAR(headWorldPos, localPos);
                    const curPos = this.staminaRingNode.position;
                    this.staminaRingNode.setPosition(
                        localPos.x + this.staminaRingOffset.x,
                        localPos.y + this.staminaRingOffset.y,
                        curPos.z,
                    );
                }
            }
        }

        // ---- Both hands free → start falling (only after first interaction) ----
        if (this._initialized && this._hasInteracted && this._checkBothHandsFree()) {
            console.log('[ClimbController] both hands free — falling!');
            this._falling = true;
            Fulcrum.resetAll();
            for (const h of this._handlers) {
                h.forceDynamic();
            }
            this._activeHandler = null;
            return;
        }

        // ---- Y-threshold fall ----
        const trackedNode = this.torsoNode || this.node;
        const worldY = trackedNode.worldPosition.y;

        if (worldY < this.fallThresholdY) {
            console.log(`[ClimbController] fell below threshold (y=${worldY.toFixed(1)})`);
            this._onFallOut();
        }
    }

    private _findNodeByName(root: Node, name: string): Node | null {
        if (root.name === name) return root;
        for (const child of root.children) {
            const found = this._findNodeByName(child, name);
            if (found) return found;
        }
        return null;
    }

    private _checkBothHandsFree(): boolean {
        const leftHand = this._handlers.find(h => h.node.name === 'LeftHand');
        const rightHand = this._handlers.find(h => h.node.name === 'RightHand');
        if (!leftHand || !rightHand) return false;
        return !leftHand.isSnapped && !rightHand.isSnapped;
    }

    // ---- State save / restore ----

    private _saveInitialState(node: Node): void {
        this._initialStates.set(node, {
            pos: node.position.clone(),
            angle: node.angle,
        });
        for (const child of node.children) {
            this._saveInitialState(child);
        }
    }

    private _onFallOut(): void {
        if (this._gameOver) return;
        console.log('[ClimbController] GAME OVER');
        this._gameOver = true;
        if (this.gameOverPanel) {
            this.gameOverPanel.active = true;
        }
        // End any active drag
        if (this._activeHandler) {
            this._activeHandler.endDrag();
            this._activeHandler = null;
        }
    }

    private _onVictory(): void {
        if (this._gameWon) return;
        console.log('[ClimbController] VICTORY!');
        this._gameWon = true;

        // 计算通关耗时
        const elapsed = (Date.now() - this._startTime) / 1000;

        // 查找当前关卡配置并评定星级
        const levelConfig = LevelConfig.LEVELS.find(l => l.id === this.currentLevelId);
        let stars = 1;
        if (levelConfig) {
            if (elapsed <= levelConfig.star3Time) {
                stars = 3;
            } else if (elapsed <= levelConfig.star2Time) {
                stars = 2;
            }
        }

        // 持久化
        setLastCompletedLevel(this.currentLevelId);
        setLevelStars(this.currentLevelId, stars);
        setLevelBestTime(this.currentLevelId, elapsed);

        if (this._activeHandler) {
            this._activeHandler.endDrag();
            this._activeHandler = null;
        }

        // 通过 GameUI 显示胜利弹窗（包含耗时和星级）
        if (this.gameUI) {
            this.gameUI.showVictory(elapsed, stars);
        } else if (this.victoryPanel) {
            // 兜底：没有 GameUI 引用时直接显示面板
            this.victoryPanel.active = true;
        }
    }

    restart(): void {
        this._gameOver = false;
        this._gameWon = false;
        this._falling = false;
        this._hasInteracted = false;
        this._stamina = GameConfig.MAX_STAMINA;
        this._prevLoggedStamina = GameConfig.MAX_STAMINA;
        this._staminaRing?.setProgress(1);
        this._startTime = Date.now();

        for (const [node, state] of this._initialStates) {
            node.setPosition(state.pos);
            node.angle = state.angle;
            const rb = node.getComponent(RigidBody2D);
            if (rb) {
                rb.type = ERigidBody2DType.Dynamic;
                rb.linearVelocity = new Vec2(0, 0);
                rb.angularVelocity = 0;
            }
        }

        Fulcrum.resetAll();
        if (this._activeHandler) {
            this._activeHandler.endDrag();
            this._activeHandler = null;
        }

        // 重新检查各肢体是否在支点范围内
        for (const h of this._handlers) {
            h.tryInitialSnap();
        }

        if (this.gameOverPanel) {
            this.gameOverPanel.active = false;
        }
        if (this.victoryPanel) {
            this.victoryPanel.active = false;
        }
    }

    private toLocal(event: EventMouse | EventTouch): Vec3 {
        // getLocation() returns screen pixel coords (origin bottom-left).
        // getUILocation() returns design-resolution coords which don't match
        // the camera's screen space → screenToWorld would always project to the
        // same world point regardless of click position.
        const loc = event.getLocation();

        if (this._camera) {
            // z=1 maps to the far plane (world z≈0) where 2D objects live.
            // z=0 would map to the near plane (~z=999) breaking XY distance checks.
            const screenPos = new Vec3(loc.x, loc.y, 1);
            const worldPos = new Vec3();
            this._camera.screenToWorld(screenPos, worldPos);

            // Convert world → Climber local space
            if (this._climberTransform) {
                const localPos = new Vec3();
                this._climberTransform.convertToNodeSpaceAR(worldPos, localPos);
                return localPos;
            }
        }

        // Fallback: manual conversion using screen-pixel coords
        const vp = view.getViewportRect();
        const ds = view.getDesignResolutionSize();
        const scaleX = vp.width / ds.width;   // screen px per design unit
        const scaleY = vp.height / ds.height;
        const originX = (vp.width - ds.width * scaleX) * 0.5;
        const originY = (vp.height - ds.height * scaleY) * 0.5;
        // loc is in screen pixels, origin at bottom-left.
        // Map to design space, then to Climber-local (centered at design center).
        const px = (loc.x - originX) / scaleX - ds.width * 0.5;
        const py = (loc.y - originY) / scaleY - ds.height * 0.5;

        const rad = this.node.eulerAngles.z * (Math.PI / 180);
        const c = Math.cos(rad);
        const s = Math.sin(rad);
        return new Vec3(px * c + py * s, -px * s + py * c, 0);
    }

    // ---- Mouse ----
    private onMouseDown(event: EventMouse): void {
        if (this._gameOver || this._gameWon || this._falling) return;
        const loc = event.getLocation();
        this.beginDrag(this.toLocal(event), new Vec3(loc.x, loc.y, 0));
    }
    private onMouseMove(event: EventMouse): void {
        if (this._gameOver || this._gameWon || this._falling) return;
        if (this._activeHandler) this._activeHandler.updateDrag(this.toLocal(event));
    }
    private onMouseUp(): void { this.endDrag(); }

    // ---- Touch ----
    private onTouchStart(event: EventTouch): void {
        if (this._gameOver || this._gameWon || this._falling) return;
        const loc = event.getLocation();
        this.beginDrag(this.toLocal(event), new Vec3(loc.x, loc.y, 0));
    }
    private onTouchMove(event: EventTouch): void {
        if (this._gameOver || this._gameWon || this._falling) return;
        if (this._activeHandler) this._activeHandler.updateDrag(this.toLocal(event));
    }
    private onTouchEnd(): void { this.endDrag(); }

    // ---- Drag logic ----
    private beginDrag(localPos: Vec3, rawUI: Vec3): void {
        if (this._gameOver || this._gameWon || this._falling || this._activeHandler) return;

        console.log(`[ClimbController] beginDrag at local=(${localPos.x.toFixed(0)},${localPos.y.toFixed(0)}) rawUI=(${rawUI.x.toFixed(0)},${rawUI.y.toFixed(0)})`);

        let nearest: LimbDragHandler | null = null;
        let nearestDist = this.touchRadius;
        for (const h of this._handlers) {
            if (h.isDragging) continue;
            const dist = Vec3.distance(h.node.position, localPos);
            console.log(`[ClimbController]   ${h.node.name} dist=${dist.toFixed(1)}`);
            if (dist < nearestDist) {
                nearestDist = dist;
                nearest = h;
            }
        }
        if (nearest) {
            console.log(`[ClimbController] -> start drag on ${nearest.node.name}`);
            this._hasInteracted = true;
            this._activeHandler = nearest;
            nearest.startDrag(localPos);
        }
    }

    private endDrag(): void {
        if (this._activeHandler) {
            console.log(`[ClimbController] endDrag on ${this._activeHandler.node.name}`);
            this._activeHandler.endDrag();
            this._activeHandler = null;
        }
    }
}

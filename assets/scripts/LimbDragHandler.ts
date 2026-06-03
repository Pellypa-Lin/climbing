import { _decorator, Component, Node, Vec2, Vec3,
    RigidBody2D, ERigidBody2DType, UITransform } from 'cc';
import { GameConfig } from './GameConfig';
import { Fulcrum } from './Fulcrum';

const { ccclass, property } = _decorator;

@ccclass('LimbDragHandler')
export class LimbDragHandler extends Component {
    @property({ type: Node, tooltip: '髋/肩关节节点' })
    pivotNode: Node | null = null;

    @property({ type: Node, tooltip: '躯干节点' })
    torsoNode: Node | null = null;

    @property({ tooltip: '肢体最大伸展距离' })
    maxReach: number = 80;

    private _rigidBody: RigidBody2D | null = null;
    private _isDragging: boolean = false;
    private _lastLocalPos: Vec3 = new Vec3();
    private _snappedFulcrum: Fulcrum | null = null;
    private _snapWorldPos: Vec3 = new Vec3();

    get isDragging(): boolean { return this._isDragging; }
    get isSnapped(): boolean { return this._snappedFulcrum !== null; }
    get isSnappedToVictory(): boolean { return this._snappedFulcrum !== null && this._snappedFulcrum.isVictory; }

    /** 在当前位置尝试吸附到支点（用于游戏初始化） */
    tryInitialSnap(): void {
        const fulcrum = Fulcrum.findAvailable(this.node.worldPosition);
        if (fulcrum) {
            this._snappedFulcrum = fulcrum;
            this._snapWorldPos.set(this.node.worldPosition);
            fulcrum.snap(this);
        }
    }

    onLoad(): void {
        this._rigidBody = this.node.getComponent(RigidBody2D);
    }

    startDrag(localPos: Vec3): void {
        if (!this._rigidBody) return;
        this._isDragging = true;
        this._rigidBody.type = ERigidBody2DType.Kinematic;
        this._rigidBody.linearVelocity = new Vec2(0, 0);
        this._rigidBody.angularVelocity = 0;
        this._lastLocalPos.set(localPos);
        this._constrainToPivot(localPos);

        if (this._snappedFulcrum) {
            this._snappedFulcrum.release(this);
            this._snappedFulcrum = null;
        }
    }

    updateDrag(localPos: Vec3): void {
        if (!this._isDragging || !this.pivotNode) return;
        this._lastLocalPos.set(localPos);
        this._constrainToPivot(localPos);

        Fulcrum.clearAllHighlights();
        for (const f of Fulcrum.all) {
            if (!f.isFull && f.isInRange(this.node.worldPosition)) {
                f.showHighlight();
            }
        }
    }

    endDrag(): void {
        if (!this._rigidBody) return;
        this._isDragging = false;

        Fulcrum.clearAllHighlights();

        const fulcrum = Fulcrum.findAvailable(this.node.worldPosition);
        if (fulcrum) {
            this._snappedFulcrum = fulcrum;
            this._snapWorldPos.set(this.node.worldPosition);
            fulcrum.snap(this);
            return;
        }

        this._rigidBody.type = ERigidBody2DType.Dynamic;
        this._rigidBody.linearVelocity = new Vec2(0, 0);
    }

    /** 强制进入 Dynamic 物理模式，跳过吸附检测（用于下落等场景） */
    forceDynamic(): void {
        this._isDragging = false;
        Fulcrum.clearAllHighlights();
        if (this._snappedFulcrum) {
            this._snappedFulcrum.release(this);
            this._snappedFulcrum = null;
        }
        if (this._rigidBody) {
            this._rigidBody.type = ERigidBody2DType.Dynamic;
            this._rigidBody.linearVelocity = new Vec2(0, 0);
        }
    }

    update(_dt: number): void {
        if (this._isDragging && this.pivotNode) {
            this._constrainToPivot(this._lastLocalPos);
            this._pullTorso(this._lastLocalPos);
        }

        if (this._snappedFulcrum && this._rigidBody) {
            this._rigidBody.type = ERigidBody2DType.Kinematic;
            const parent = this.node.parent;
            if (parent) {
                const transform = parent.getComponent(UITransform);
                if (transform) {
                    const localPos = new Vec3();
                    transform.convertToNodeSpaceAR(this._snapWorldPos, localPos);
                    this.node.setPosition(localPos);
                }
            }
        }
    }

    private _constrainToPivot(localPos: Vec3): void {
        if (!this.pivotNode) return;
        const pivot = this.pivotNode.position;
        const dir = localPos.clone().subtract(pivot);
        const len = dir.length();
        if (len > this.maxReach) {
            dir.normalize().multiplyScalar(this.maxReach);
            this.node.setPosition(pivot.clone().add(dir));
        } else {
            this.node.setPosition(localPos);
        }
    }

    private _pullTorso(localPos: Vec3): void {
        if (!this.torsoNode || !this.pivotNode) return;
        const pivot = this.pivotNode.position;
        const dir = localPos.clone().subtract(pivot);
        const dist = dir.length();
        if (dist <= this.maxReach || dist < 0.001) return;

        const dirNorm = dir.clone().normalize();
        const torsoRb = this.torsoNode.getComponent(RigidBody2D);
        if (!torsoRb) return;

        const excess = dist - this.maxReach;
        const pull = Math.min(excess * 0.1, GameConfig.TORSO_PULL_FORCE);

        const parentAngle = this.node.parent?.angle ?? 0;
        const rad = parentAngle * (Math.PI / 180);
        const c = Math.cos(rad);
        const s = Math.sin(rad);
        const wx = dirNorm.x * c - dirNorm.y * s;
        const wy = dirNorm.x * s + dirNorm.y * c;

        torsoRb.applyLinearImpulseToCenter(
            new Vec2(wx * pull, wy * pull),
            true,
        );
    }
}

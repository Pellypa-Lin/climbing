import { _decorator, Component, Vec2, Vec3, Sprite, UITransform, PolygonCollider2D, Node } from 'cc';
import { LimbDragHandler } from './LimbDragHandler';

const { ccclass, property } = _decorator;

@ccclass('Fulcrum')
export class Fulcrum extends Component {
    @property({ tooltip: '吸附半径（兜底，无 Sprite 时使用）' })
    snapRadius: number = 60;

    @property({ type: Node, tooltip: '高亮描边节点（被触碰时显示）' })
    highlightNode: Node | null = null;

    @property({ tooltip: '同时可吸附的肢体数量上限，默认 1' })
    capacity: number = 1;

    @property({ tooltip: '是否为通关支点。手部吸附到此支点时触发通关' })
    isVictory: boolean = false;

    private _snappedLimbs: LimbDragHandler[] = [];
    private static _all: Fulcrum[] = [];

    get snappedLimb(): LimbDragHandler | null { return this._snappedLimbs[0] || null; }
    get isFull(): boolean { return this._snappedLimbs.length >= this.capacity; }
    static get all(): Fulcrum[] { return Fulcrum._all; }

    static onVictorySnap: ((handler: LimbDragHandler) => void) | null = null;

    onLoad(): void {
        Fulcrum._all.push(this);
        if (this.highlightNode) this.highlightNode.active = false;
    }

    onDestroy(): void {
        const idx = Fulcrum._all.indexOf(this);
        if (idx >= 0) Fulcrum._all.splice(idx, 1);
    }

    /** 检测世界坐标点是否在支点抓取范围内 */
    isInRange(worldPos: Vec3): boolean {
        // 1) PolygonCollider2D 精确不规则检测
        const poly = this.node.getComponent(PolygonCollider2D);
        if (poly) {
            return this._checkPolygon(poly, worldPos);
        }

        // 2) Sprite 图形边界检测
        const sprite = this.node.getComponent(Sprite);
        const ui = this.node.getComponent(UITransform);
        if (sprite && sprite.spriteFrame && ui) {
            return this._checkSpriteBounds(ui, worldPos);
        }

        // 3) 兜底：圆形距离检测
        return Vec3.distance(this.node.worldPosition, worldPos) <= this.snapRadius;
    }

    private _checkPolygon(poly: PolygonCollider2D, worldPos: Vec3): boolean {
        const ui = this.node.getComponent(UITransform);
        if (!ui) return false;

        // 世界坐标 → 支点本地坐标
        const localPos = new Vec3();
        ui.convertToNodeSpaceAR(worldPos, localPos);

        const points = poly.points;
        if (points.length < 3) return false;

        return this._pointInPolygon(new Vec2(localPos.x, localPos.y), points);
    }

    private _checkSpriteBounds(ui: UITransform, worldPos: Vec3): boolean {
        const localPos = new Vec3();
        ui.convertToNodeSpaceAR(worldPos, localPos);

        const anchorX = ui.anchorX;
        const anchorY = ui.anchorY;
        const w = ui.width;
        const h = ui.height;

        const left = -anchorX * w;
        const right = left + w;
        const bottom = -anchorY * h;
        const top = bottom + h;

        return localPos.x >= left && localPos.x <= right &&
               localPos.y >= bottom && localPos.y <= top;
    }

    private _pointInPolygon(point: Vec2, vertices: readonly Vec2[]): boolean {
        let inside = false;
        const n = vertices.length;
        for (let i = 0, j = n - 1; i < n; j = i++) {
            const xi = vertices[i].x, yi = vertices[i].y;
            const xj = vertices[j].x, yj = vertices[j].y;
            if ((yi > point.y) !== (yj > point.y) &&
                point.x < ((xj - xi) * (point.y - yi)) / (yj - yi) + xi) {
                inside = !inside;
            }
        }
        return inside;
    }

    // ---- 吸附 ----

    snap(limb: LimbDragHandler): void {
        if (this._snappedLimbs.indexOf(limb) >= 0) return;
        this._snappedLimbs.push(limb);
        if (this.isFull && this.highlightNode) {
            this.highlightNode.active = false;
        }
        if (this.isVictory) {
            Fulcrum.onVictorySnap?.(limb);
        }
    }

    release(limb?: LimbDragHandler): void {
        if (limb) {
            const idx = this._snappedLimbs.indexOf(limb);
            if (idx >= 0) this._snappedLimbs.splice(idx, 1);
        } else {
            this._snappedLimbs.length = 0;
        }
    }

    // ---- 高亮 ----

    showHighlight(): void {
        if (this.highlightNode && !this.isFull) {
            this.highlightNode.active = true;
        }
    }

    hideHighlight(): void {
        if (this.highlightNode) {
            this.highlightNode.active = false;
        }
    }

    static clearAllHighlights(): void {
        for (const f of Fulcrum._all) f.hideHighlight();
    }

    // ---- 静态查找 ----

    /** 找到最近的、未被占用的、且 worldPos 在其范围内的支点 */
    static findAvailable(worldPos: Vec3): Fulcrum | null {
        let best: Fulcrum | null = null;
        let bestDist = Infinity;
        for (const f of Fulcrum._all) {
            if (f.isFull) continue;
            if (!f.node?.active) continue;
            if (!f.isInRange(worldPos)) continue;
            const d = Vec3.distance(f.node.worldPosition, worldPos);
            if (d < bestDist) {
                bestDist = d;
                best = f;
            }
        }
        return best;
    }

    /** 释放所有支点上吸附的肢体 */
    static resetAll(): void {
        for (const f of Fulcrum._all) {
            f._snappedLimbs.length = 0;
        }
    }
}

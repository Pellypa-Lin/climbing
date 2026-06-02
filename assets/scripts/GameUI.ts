import { _decorator, Component, Node, EventTouch, EventMouse, UITransform, Vec3, Camera, director } from 'cc';
import { ClimbController } from './ClimbController';

const { ccclass, property } = _decorator;

@ccclass('GameUI')
export class GameUI extends Component {
    @property({ type: ClimbController, tooltip: 'ClimbController 引用' })
    climbController: ClimbController | null = null;

    private _canvas: Node | null = null;
    private _camera: Camera | null = null;

    onLoad(): void {
        this._canvas = this.node.parent;
    }

    start(): void {
        if (this._canvas) {
            // Cache camera for screen → world conversion
            const cameraNode = this._canvas.getChildByName('Camera');
            this._camera = cameraNode?.getComponent(Camera) ?? null;

            this._canvas.on(Node.EventType.TOUCH_END, this._onClick, this);
            this._canvas.on(Node.EventType.MOUSE_UP, this._onClick, this);
        }
    }

    onDestroy(): void {
        if (this._canvas) {
            this._canvas.off(Node.EventType.TOUCH_END, this._onClick, this);
            this._canvas.off(Node.EventType.MOUSE_UP, this._onClick, this);
        }
    }

    private _onClick(event: EventTouch | EventMouse): void {
        if (!this.node.active) return;

        // Convert screen pixel coords → world (design resolution) coords,
        // same approach as ClimbController.toLocal().
        const loc = event.getLocation();
        let worldX = loc.x;
        let worldY = loc.y;

        if (this._camera) {
            const screenPos = new Vec3(loc.x, loc.y, 1);
            const worldPos = new Vec3();
            this._camera.screenToWorld(screenPos, worldPos);
            worldX = worldPos.x;
            worldY = worldPos.y;
        }

        const restartBtn = this._findNodeByName(this.node, 'RestartButton');
        if (restartBtn && this._hitTest(restartBtn, worldX, worldY)) {
            console.log('[GameUI] RestartButton clicked');
            this.climbController?.restart();
            return;
        }

        const homeBtn = this._findNodeByName(this.node, 'HomeButton');
        if (homeBtn && this._hitTest(homeBtn, worldX, worldY)) {
            console.log('[GameUI] HomeButton clicked');
            director.loadScene('HomeScene');
            return;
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

    private _hitTest(btnNode: Node, wx: number, wy: number): boolean {
        const ut = btnNode.getComponent(UITransform);
        if (!ut) return false;
        const wp = btnNode.worldPosition;
        const ap = ut.anchorPoint;
        const w = ut.width;
        const h = ut.height;
        const left = wp.x - ap.x * w;
        const bottom = wp.y - ap.y * h;
        return wx >= left && wx <= left + w
            && wy >= bottom && wy <= bottom + h;
    }
}

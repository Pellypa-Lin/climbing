// assets/scripts/HomeUI.ts

import { _decorator, Component, Node, EventTouch, EventMouse,
    UITransform, Vec3, Camera, Label, Sprite, Color, director } from 'cc';
import { LevelConfig, isLevelUnlocked, getPlayerStarsDisplay, getLevelBestTime } from './LevelConfig';
import { applyEnginePatch } from './EnginePatch';

const { ccclass } = _decorator;

interface CardEntry {
    levelId: number;
    cardNode: Node;
    bgNode: Node;
    iconNode: Node;
    lockNode: Node;
    starsNode: Node;
    timeNode: Node;
}

@ccclass('HomeUI')
export class HomeUI extends Component {
    private static readonly CARD_WIDTH = 280;
    private static readonly CARD_HEIGHT = 260;
    private static readonly COLS = 3;
    private static readonly PADDING_X = 60;
    private static readonly PADDING_Y = 40;
    private static readonly GRID_OFFSET_Y = -40;

    private _camera: Camera | null = null;
    private _canvasTransform: UITransform | null = null;
    private _cards: CardEntry[] = [];

    onLoad(): void {
        const canvas = this.node;
        const cameraNode = canvas.getChildByName('Camera');
        this._camera = cameraNode?.getComponent(Camera) ?? null;
        this._canvasTransform = canvas.getComponent(UITransform);
    }

    start(): void {
        applyEnginePatch();

        this.node.on(Node.EventType.TOUCH_END, this._onClick, this);
        this.node.on(Node.EventType.MOUSE_UP, this._onClick, this);
        this._buildCards();
        this._refreshAllCards();
    }

    onDestroy(): void {
        this.node.off(Node.EventType.TOUCH_END, this._onClick, this);
        this.node.off(Node.EventType.MOUSE_UP, this._onClick, this);
    }

    private _buildCards(): void {
        const gridW = HomeUI.COLS * HomeUI.CARD_WIDTH + (HomeUI.COLS - 1) * HomeUI.PADDING_X;
        const gridH = 2 * HomeUI.CARD_HEIGHT + HomeUI.PADDING_Y;

        const startX = -gridW / 2 + HomeUI.CARD_WIDTH / 2;
        const startY = gridH / 2 - HomeUI.CARD_HEIGHT / 2 + HomeUI.GRID_OFFSET_Y;

        const levels = LevelConfig.LEVELS;

        for (let i = 0; i < levels.length; i++) {
            const level = levels[i];
            const row = Math.floor(i / HomeUI.COLS);
            const col = i % HomeUI.COLS;
            const posX = startX + col * (HomeUI.CARD_WIDTH + HomeUI.PADDING_X);
            const posY = startY - row * (HomeUI.CARD_HEIGHT + HomeUI.PADDING_Y);

            const cardNode = new Node(`Card_${level.id}`);
            cardNode.setPosition(posX, posY, 0);
            cardNode.addComponent(UITransform).setContentSize(HomeUI.CARD_WIDTH, HomeUI.CARD_HEIGHT);

            // CardBg
            const bgNode = new Node('CardBg');
            bgNode.addComponent(UITransform).setContentSize(HomeUI.CARD_WIDTH, HomeUI.CARD_HEIGHT);
            const bgSprite = bgNode.addComponent(Sprite);
            bgSprite.color = new Color(255, 255, 255, 255);
            bgNode.setParent(cardNode);

            // Icon
            const iconNode = new Node('Icon');
            iconNode.addComponent(UITransform).setContentSize(64, 64);
            iconNode.setPosition(0, 30, 0);
            iconNode.addComponent(Sprite);
            iconNode.setParent(cardNode);

            // LevelLabel
            const labelNode = new Node('LevelLabel');
            labelNode.addComponent(UITransform).setContentSize(200, 40);
            labelNode.setPosition(0, -40, 0);
            const label = labelNode.addComponent(Label);
            label.string = `第 ${level.id} 关`;
            label.fontSize = 28;
            label.color = new Color(80, 60, 40, 255);
            label.horizontalAlign = Label.HorizontalAlign.CENTER;
            label.verticalAlign = Label.VerticalAlign.CENTER;
            labelNode.setParent(cardNode);

            // StarsLabel — 玩家实际星级
            const starsNode = new Node('StarsLabel');
            starsNode.addComponent(UITransform).setContentSize(200, 30);
            starsNode.setPosition(0, -75, 0);
            const starsLabel = starsNode.addComponent(Label);
            starsLabel.string = getPlayerStarsDisplay(level.id);
            starsLabel.fontSize = 24;
            starsLabel.color = new Color(200, 160, 40, 255);
            starsLabel.horizontalAlign = Label.HorizontalAlign.CENTER;
            starsLabel.verticalAlign = Label.VerticalAlign.CENTER;
            starsNode.setParent(cardNode);

            // TimeLabel — 最佳通关时间
            const timeNode = new Node('TimeLabel');
            timeNode.addComponent(UITransform).setContentSize(200, 24);
            timeNode.setPosition(0, -100, 0);
            const timeLabel = timeNode.addComponent(Label);
            timeLabel.string = '';
            timeLabel.fontSize = 18;
            timeLabel.color = new Color(120, 120, 120, 255);
            timeLabel.horizontalAlign = Label.HorizontalAlign.CENTER;
            timeLabel.verticalAlign = Label.VerticalAlign.CENTER;
            timeNode.setParent(cardNode);

            // Lock overlay
            const lockNode = new Node('Lock');
            lockNode.addComponent(UITransform).setContentSize(HomeUI.CARD_WIDTH, HomeUI.CARD_HEIGHT);
            const lockSprite = lockNode.addComponent(Sprite);
            lockSprite.color = new Color(80, 80, 80, 180);
            lockNode.active = false;

            const lockLabelNode = new Node('LockLabel');
            lockLabelNode.addComponent(UITransform).setContentSize(80, 80);
            const lockLabel = lockLabelNode.addComponent(Label);
            lockLabel.string = '🔒';
            lockLabel.fontSize = 50;
            lockLabel.color = new Color(255, 255, 255, 200);
            lockLabel.horizontalAlign = Label.HorizontalAlign.CENTER;
            lockLabel.verticalAlign = Label.VerticalAlign.CENTER;
            lockLabelNode.setParent(lockNode);

            lockNode.setParent(cardNode);
            cardNode.setParent(this.node);

            this._cards.push({ levelId: level.id, cardNode, bgNode, iconNode, lockNode, starsNode, timeNode });
        }
    }

    private _refreshAllCards(): void {
        for (const card of this._cards) {
            const unlocked = isLevelUnlocked(card.levelId);
            card.lockNode.active = !unlocked;

            const grey = new Color(150, 150, 150, 200);
            const white = new Color(255, 255, 255, 255);

            const bgSprite = card.bgNode.getComponent(Sprite);
            if (bgSprite) bgSprite.color = unlocked ? white : grey;

            const iconSprite = card.iconNode.getComponent(Sprite);
            if (iconSprite) iconSprite.color = unlocked ? white : grey;

            // 刷新星级显示
            const starsLabel = card.starsNode.getComponent(Label);
            if (starsLabel) {
                starsLabel.string = getPlayerStarsDisplay(card.levelId);
            }

            // 刷新最佳时间
            const timeLabel = card.timeNode.getComponent(Label);
            const bestTime = getLevelBestTime(card.levelId);
            if (timeLabel) {
                if (bestTime > 0) {
                    timeLabel.string = `最快 ${bestTime.toFixed(1)}s`;
                    card.timeNode.active = true;
                } else {
                    card.timeNode.active = false;
                }
            }
        }
    }

    private _onClick(event: EventTouch | EventMouse): void {
        const loc = event.getLocation();
        let worldX = loc.x;
        let worldY = loc.y;

        if (this._camera) {
            const worldPos = new Vec3();
            this._camera.screenToWorld(new Vec3(loc.x, loc.y, 1), worldPos);
            worldX = worldPos.x;
            worldY = worldPos.y;
        }

        for (const card of this._cards) {
            if (!this._hitTest(card.cardNode, worldX, worldY)) continue;

            if (!isLevelUnlocked(card.levelId)) {
                console.log(`[HomeUI] Level ${card.levelId} is locked`);
                return;
            }

            const level = LevelConfig.LEVELS.find(l => l.id === card.levelId);
            if (level) {
                console.log(`[HomeUI] Loading scene: ${level.sceneName}`);
                director.loadScene(level.sceneName);
            }
            return;
        }
    }

    private _hitTest(node: Node, wx: number, wy: number): boolean {
        const ut = node.getComponent(UITransform);
        if (!ut) return false;
        const wp = node.worldPosition;
        const ap = ut.anchorPoint;
        const w = ut.width;
        const h = ut.height;
        const left = wp.x - ap.x * w;
        const bottom = wp.y - ap.y * h;
        return wx >= left && wx <= left + w
            && wy >= bottom && wy <= bottom + h;
    }
}

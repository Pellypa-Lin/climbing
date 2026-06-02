import { _decorator, Component, Sprite } from 'cc';

const { ccclass, property } = _decorator;

@ccclass('StaminaRing')
export class StaminaRing extends Component {
    @property({ type: Sprite, tooltip: '填充圆环 Sprite' })
    fillSprite: Sprite | null = null;

    onLoad(): void {
        if (this.fillSprite) {
            this.fillSprite.type = Sprite.Type.FILLED;
            this.fillSprite.fillType = Sprite.FillType.RADIAL;
            this.fillSprite.fillStart = 0.25; // 从顶部(12点方向)开始
            this.fillSprite.fillRange = 1;
            console.log('[StaminaRing] Sprite configured: FILLED + RADIAL, fillStart=0.25');
        } else {
            console.warn('[StaminaRing] fillSprite 未配置！请在编辑器中将 Fill 节点拖入 fillSprite 属性');
        }
    }

    setProgress(ratio: number): void {
        if (this.fillSprite) {
            const v = Math.max(0, Math.min(1, ratio));
            this.fillSprite.fillRange = v;
        }
    }
}

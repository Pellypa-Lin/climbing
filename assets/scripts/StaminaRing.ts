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
            this.fillSprite.fillStart = 0.25;
            this.fillSprite.fillRange = 1;
            console.log('[StaminaRing] fillSprite configured');
        } else {
            console.warn('[StaminaRing] fillSprite is null');
        }
    }

    setProgress(ratio: number): void {
        if (this.fillSprite) {
            const v = Math.max(0, Math.min(1, ratio));
            this.fillSprite.fillRange = v;
        }
    }
}

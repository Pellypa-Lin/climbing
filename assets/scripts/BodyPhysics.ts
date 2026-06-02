// assets/scripts/BodyPhysics.ts

import { _decorator, Component, RigidBody2D, BoxCollider2D } from 'cc';
import { GameConfig } from './GameConfig';

const { ccclass } = _decorator;

@ccclass('BodyPhysics')
export class BodyPhysics extends Component {
    private _rigidBody: RigidBody2D | null = null;

    onLoad(): void {
        this._rigidBody = this.node.getComponent(RigidBody2D);
        if (!this._rigidBody) {
            this._rigidBody = this.node.addComponent(RigidBody2D);
        }

        let collider = this.node.getComponent(BoxCollider2D);
        if (!collider) {
            collider = this.node.addComponent(BoxCollider2D);
        }
        collider.size.set(GameConfig.TORSO_COLLIDER_W, GameConfig.TORSO_COLLIDER_H);
    }

    get rigidBody(): RigidBody2D | null {
        return this._rigidBody;
    }
}

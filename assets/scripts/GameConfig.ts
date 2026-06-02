/**
 * Phase 1 — Ragdoll physics constants.
 */
export const GameConfig = {
    // --- Mass ---
    TORSO_MASS: 10,
    HEAD_MASS: 2,
    UPPER_ARM_MASS: 2,
    LOWER_ARM_MASS: 1.5,
    HAND_MASS: 1,
    UPPER_LEG_MASS: 3,
    LOWER_LEG_MASS: 2,
    FOOT_MASS: 1.5,

    // --- Collider sizes (width, height for Box; radius for Circle) ---
    TORSO_COLLIDER_W: 30,
    TORSO_COLLIDER_H: 50,
    HEAD_RADIUS: 14,
    UPPER_ARM_COLLIDER_W: 8,
    UPPER_ARM_COLLIDER_H: 28,
    LOWER_ARM_COLLIDER_W: 7,
    LOWER_ARM_COLLIDER_H: 24,
    HAND_RADIUS: 14,
    UPPER_LEG_COLLIDER_W: 12,
    UPPER_LEG_COLLIDER_H: 32,
    LOWER_LEG_COLLIDER_W: 10,
    LOWER_LEG_COLLIDER_H: 30,
    FOOT_RADIUS: 12,

    // --- Drag ---
    MAX_DRAG_REACH: 250,

    // Torso pull when hand is at full extension (impulse per frame)
    TORSO_PULL_FORCE: 4,

    // --- Stamina ---
    MAX_STAMINA: 100,
    STAMINA_DRAIN_RATE: 25,    // 拖拽时每秒消耗
    STAMINA_RECOVERY_RATE: 30, // 全部松手时每秒恢复

    // --- Physics ---
    GRAVITY_SCALE: 3.0,
    LINEAR_DAMPING: 0.2,
    ANGULAR_DAMPING: 0.4,
};
Object.freeze(GameConfig);

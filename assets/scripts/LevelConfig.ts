// assets/scripts/LevelConfig.ts

import { sys } from 'cc';

export interface LevelData {
    id: number;
    name: string;
    sceneName: string;
    difficulty: number;      // 1, 2, or 3
    unlockRequirement: number; // level id that must be completed first (0 = always unlocked)
}

export const LevelConfig = {
    STORAGE_KEY: 'climbing_last_completed_level',
    TOTAL_LEVELS: 6,
    LEVELS: Object.freeze([
        { id: 1, name: '初级攀岩', sceneName: 'scene', difficulty: 1, unlockRequirement: 0 },
        { id: 2, name: '岩壁初探', sceneName: 'scene', difficulty: 1, unlockRequirement: 1 },
        { id: 3, name: '悬崖挑战', sceneName: 'scene', difficulty: 2, unlockRequirement: 2 },
        { id: 4, name: '峭壁攀登', sceneName: 'scene', difficulty: 2, unlockRequirement: 3 },
        { id: 5, name: '险峰征途', sceneName: 'scene', difficulty: 3, unlockRequirement: 4 },
        { id: 6, name: '巅峰对决', sceneName: 'scene', difficulty: 3, unlockRequirement: 5 },
    ]) as readonly LevelData[],
} as const;
Object.freeze(LevelConfig);

export function getLastCompletedLevel(): number {
    const val = sys.localStorage.getItem(LevelConfig.STORAGE_KEY);
    if (val !== null && val !== undefined && val !== '') {
        const parsed = parseInt(val, 10);
        return isNaN(parsed) ? 0 : Math.max(0, Math.min(parsed, LevelConfig.TOTAL_LEVELS));
    }
    return 0;
}

export function setLastCompletedLevel(levelId: number): void {
    const current = getLastCompletedLevel();
    if (levelId > current) {
        sys.localStorage.setItem(LevelConfig.STORAGE_KEY, levelId.toString());
    }
}

export function isLevelUnlocked(levelId: number): boolean {
    if (levelId === 1) return true;
    const config = LevelConfig.LEVELS.find(l => l.id === levelId);
    if (!config) return false;
    if (config.unlockRequirement === 0) return true;
    return getLastCompletedLevel() >= config.unlockRequirement;
}

export function getDifficultyStars(difficulty: number): string {
    if (difficulty === 1) return '★☆☆';
    if (difficulty === 2) return '★★☆';
    return '★★★';
}

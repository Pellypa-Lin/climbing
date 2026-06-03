// assets/scripts/LevelConfig.ts

import { sys } from 'cc';

export interface LevelData {
    id: number;
    name: string;
    sceneName: string;
    difficulty: number;      // 1, 2, or 3
    unlockRequirement: number; // level id that must be completed first (0 = always unlocked)
    star3Time: number;       // 3 星时间阈值（秒）
    star2Time: number;       // 2 星时间阈值（秒）
}

export const LevelConfig = {
    STORAGE_KEY: 'climbing_last_completed_level',
    STORAGE_STARS_KEY: 'climbing_level_stars',
    STORAGE_TIMES_KEY: 'climbing_level_times',
    TOTAL_LEVELS: 6,
    LEVELS: Object.freeze([
        { id: 1, name: '初级攀岩', sceneName: 'level_1', difficulty: 1, unlockRequirement: 0, star3Time: 15, star2Time: 30 },
        { id: 2, name: '岩壁初探', sceneName: 'level_2', difficulty: 1, unlockRequirement: 1, star3Time: 18, star2Time: 35 },
        { id: 3, name: '悬崖挑战', sceneName: 'level_3', difficulty: 2, unlockRequirement: 2, star3Time: 25, star2Time: 50 },
        { id: 4, name: '峭壁攀登', sceneName: 'level_4', difficulty: 2, unlockRequirement: 3, star3Time: 30, star2Time: 60 },
        { id: 5, name: '险峰征途', sceneName: 'level_5', difficulty: 3, unlockRequirement: 4, star3Time: 40, star2Time: 80 },
        { id: 6, name: '巅峰对决', sceneName: 'level_6', difficulty: 3, unlockRequirement: 5, star3Time: 50, star2Time: 100 },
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

// ─── 星级持久化 ───

function _readStarsMap(): Record<string, number> {
    const raw = sys.localStorage.getItem(LevelConfig.STORAGE_STARS_KEY);
    if (!raw) return {};
    try {
        return JSON.parse(raw) as Record<string, number>;
    } catch {
        return {};
    }
}

function _writeStarsMap(map: Record<string, number>): void {
    sys.localStorage.setItem(LevelConfig.STORAGE_STARS_KEY, JSON.stringify(map));
}

function _readTimesMap(): Record<string, number> {
    const raw = sys.localStorage.getItem(LevelConfig.STORAGE_TIMES_KEY);
    if (!raw) return {};
    try {
        return JSON.parse(raw) as Record<string, number>;
    } catch {
        return {};
    }
}

function _writeTimesMap(map: Record<string, number>): void {
    sys.localStorage.setItem(LevelConfig.STORAGE_TIMES_KEY, JSON.stringify(map));
}

export function getLevelStars(levelId: number): number {
    const map = _readStarsMap();
    return map[String(levelId)] ?? 0;
}

export function setLevelStars(levelId: number, stars: number): void {
    const map = _readStarsMap();
    const key = String(levelId);
    const current = map[key] ?? 0;
    if (stars > current) {
        map[key] = stars;
        _writeStarsMap(map);
    }
}

export function getLevelBestTime(levelId: number): number {
    const map = _readTimesMap();
    return map[String(levelId)] ?? 0;
}

export function setLevelBestTime(levelId: number, time: number): void {
    const map = _readTimesMap();
    const key = String(levelId);
    const current = map[key];
    if (current === undefined || time < current) {
        map[key] = time;
        _writeTimesMap(map);
    }
}

export function getTotalStars(): number {
    const map = _readStarsMap();
    let total = 0;
    for (const v of Object.values(map)) {
        total += v;
    }
    return total;
}

export function getPlayerStarsDisplay(levelId: number): string {
    const stars = getLevelStars(levelId);
    if (stars >= 3) return '★★★';
    if (stars === 2) return '★★☆';
    if (stars === 1) return '★☆☆';
    return '☆☆☆';
}

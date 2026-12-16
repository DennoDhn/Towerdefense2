import type { EnemyId } from '../data/types';
import type { RunSnapshot } from '../game/game';

export interface MapProgress {
  stars: number;
  nightmare: number;
  endless: number;
  plays: number;
}

export interface Settings {
  music: number;
  sfx: number;
  shake: boolean;
  dmgNumbers: boolean;
  quality: 'high' | 'low';
  showRanges: boolean;
}

export interface SaveData {
  v: number;
  cogs: number;
  cogsEarned: number;
  maps: Record<string, MapProgress | undefined>;
  workshop: Record<string, number>;
  seen: EnemyId[];
  achievements: string[];
  specsUsed: string[];
  stats: { kills: number; bossKills: number; runs: number; wins: number; gold: number; playTime: number; towers: number };
  daily: { last: string; streak: number; completed: number; best: Record<string, number> };
  settings: Settings;
  tutorial: boolean;
  run: (RunSnapshot & { dailyKey?: string }) | null;
}

const KEY = 'boltwerk.save.v1';

export function freshSave(): SaveData {
  return {
    v: 1, cogs: 0, cogsEarned: 0, maps: {}, workshop: {}, seen: [], achievements: [], specsUsed: [],
    stats: { kills: 0, bossKills: 0, runs: 0, wins: 0, gold: 0, playTime: 0, towers: 0 },
    daily: { last: '', streak: 0, completed: 0, best: {} },
    settings: { music: 0.5, sfx: 0.8, shake: true, dmgNumbers: true, quality: 'high', showRanges: false },
    tutorial: false,
    run: null,
  };
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return freshSave();
    const data = JSON.parse(raw);
    // merge with defaults so new fields survive updates
    const f = freshSave();
    return {
      ...f, ...data,
      stats: { ...f.stats, ...data.stats },
      daily: { ...f.daily, ...data.daily },
      settings: { ...f.settings, ...data.settings },
    };
  } catch {
    return freshSave();
  }
}

let pending = 0;
export function writeSave(s: SaveData, immediate = false) {
  const doWrite = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(s));
    } catch {
      /* storage full or unavailable – nothing sensible to do */
    }
  };
  if (immediate) {
    clearTimeout(pending);
    doWrite();
    return;
  }
  clearTimeout(pending);
  pending = window.setTimeout(doWrite, 150);
}

export function resetSave(): SaveData {
  localStorage.removeItem(KEY);
  return freshSave();
}

/** ask the browser to keep our storage (prevents eviction on iOS/Android when installed) */
export function requestPersistence() {
  navigator.storage?.persist?.().catch(() => undefined);
}

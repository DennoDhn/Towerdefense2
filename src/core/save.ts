import type { EnemyId } from '../data/types';
import type { RunSnapshot } from '../game/game';
import type { Contract } from './career';

export interface MapProgress {
  stars: number;
  nightmare: number;
  endless: number;
  plays: number;
  /** best boss-rush wave (9 = all bosses beaten) */
  bossrush?: number;
  recruit?: number;
  /** fastest campaign win in seconds */
  fastest?: number;
}

export interface Settings {
  music: number;
  sfx: number;
  shake: boolean;
  dmgNumbers: boolean;
  quality: 'high' | 'low';
  showRanges: boolean;
  /** touch: second tap confirms builds/specs */
  touchConfirm: boolean;
  /** cosmetic paint job for all towers */
  paint: string;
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
  /** contextual one-time tips already shown */
  tips: string[];
  run: (RunSnapshot & { dailyKey?: string; weeklyKey?: string }) | null;
  career: { xp: number; level: number };
  contracts: { list: Contract[]; n: number; reroll: boolean; completed: number };
  weekly: { done: Record<string, boolean>; completed: number };
  records: { synergies: number; bestHit: number; maxKills: number };
}

const KEY = 'boltwerk.save.v1';

export function freshSave(): SaveData {
  return {
    v: 2, cogs: 0, cogsEarned: 0, maps: {}, workshop: {}, seen: [], achievements: [], specsUsed: [],
    stats: { kills: 0, bossKills: 0, runs: 0, wins: 0, gold: 0, playTime: 0, towers: 0 },
    daily: { last: '', streak: 0, completed: 0, best: {} },
    settings: { music: 0.5, sfx: 0.8, shake: true, dmgNumbers: true, quality: 'high', showRanges: false, touchConfirm: true, paint: 'werk' },
    tutorial: false,
    tips: [],
    run: null,
    career: { xp: 0, level: 1 },
    contracts: { list: [], n: 0, reroll: true, completed: 0 },
    weekly: { done: {}, completed: 0 },
    records: { synergies: 0, bestHit: 0, maxKills: 0 },
  };
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return freshSave();
    return migrate(JSON.parse(raw));
  } catch {
    return freshSave();
  }
}

/** merge any (older) save with defaults so new fields survive updates */
export function migrate(data: Partial<SaveData>): SaveData {
  const f = freshSave();
  return {
    ...f, ...data,
    v: 2,
    stats: { ...f.stats, ...data.stats },
    daily: { ...f.daily, ...data.daily },
    settings: { ...f.settings, ...data.settings },
    career: { ...f.career, ...data.career },
    contracts: { ...f.contracts, ...data.contracts },
    weekly: { ...f.weekly, ...data.weekly },
    records: { ...f.records, ...data.records },
    maps: data.maps ?? {},
    workshop: data.workshop ?? {},
    seen: data.seen ?? [],
    achievements: data.achievements ?? [],
    specsUsed: data.specsUsed ?? [],
  };
}

/** portable save code for backups / moving devices */
export function exportSave(s: SaveData): string {
  const json = JSON.stringify({ ...s, run: null });
  return 'BOLTWERK1:' + btoa(unescape(encodeURIComponent(json)));
}

export function importSave(text: string): SaveData | null {
  try {
    const t = text.trim();
    const json = t.startsWith('BOLTWERK1:') ? decodeURIComponent(escape(atob(t.slice(10)))) : t;
    const d = JSON.parse(json);
    if (!d || typeof d !== 'object' || typeof d.cogs !== 'number' || !d.stats) return null;
    return migrate(d);
  } catch {
    return null;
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

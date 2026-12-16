import { defaultMeta } from '../src/game/config';

/** roughly the permanent upgrades a player owns when reaching map i */
export function expectedMeta(i: number) {
  const m = defaultMeta();
  m.startGold = 25 * i;
  for (const k in m.dmg) m.dmg[k as keyof typeof m.dmg] = 1 + 0.06 * i;
  return m;
}
